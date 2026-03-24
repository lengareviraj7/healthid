/* ===== backend/services/cloudinary.js ===== */
// Cloudinary file storage — uses Cloudinary if creds provided, else local disk
let cloudinary = null;

try {
  if (process.env.CLOUDINARY_CLOUD_NAME) {
    cloudinary = require('cloudinary').v2;
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key:    process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
    });
    console.log('☁️  Cloudinary configured');
  }
} catch {}

/**
 * Upload a file buffer or local path to Cloudinary (or return a local URL).
 * @param {string} filePath  — absolute path to local file
 * @param {string} folder    — Cloudinary folder (e.g. 'healthid/reports')
 * @param {string} publicId  — optional filename override
 */
async function uploadFile(filePath, folder = 'healthid/reports', publicId = null) {
  if (!cloudinary) {
    // No Cloudinary — serve from local /uploads/ folder
    console.log('📁 [LOCAL STORAGE] File stored at:', filePath);
    const filename = require('path').basename(filePath);
    return {
      url:      `http://localhost:3001/uploads/${filename}`,
      publicId: filename,
      source:   'local',
    };
  }

  const options = { folder, resource_type: 'auto' };
  if (publicId) options.public_id = publicId;

  const result = await cloudinary.uploader.upload(filePath, options);
  console.log(`☁️  Cloudinary upload: ${result.secure_url}`);
  return {
    url:      result.secure_url,
    publicId: result.public_id,
    source:   'cloudinary',
  };
}

/**
 * Delete a file from Cloudinary (or do nothing for local).
 */
async function deleteFile(publicId) {
  if (!cloudinary) return;
  await cloudinary.uploader.destroy(publicId);
}

module.exports = { uploadFile, deleteFile, isCloudinaryEnabled: () => !!cloudinary };
