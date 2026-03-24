const express = require('express');
const router  = express.Router();
const multer  = require('multer');
const { GoogleGenAI } = require('@google/genai');

const upload = multer({ storage: multer.memoryStorage() });

router.post('/', upload.single('file'), async (req, res) => {
  try {
    const textData = req.body.text; // Text pasted or extracted client side
    const fileData = req.file;      // Uploaded PDF/Image

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ 
        success: false, 
        message: 'Gemini API Key missing in backend/.env' 
      });
    }

    const ai = new GoogleGenAI({ apiKey });
    
    // Determine input for Gemini
    let contentParts = [];
    if (fileData) {
      // Future: add proper multimodality (image/pdf) processing here if needed
      // For now, we rely on the text input being passed from the frontend for simplicity, 
      // or we just process whatever text was sent alongside the file.
      if (!textData) {
         return res.status(400).json({ success: false, message: 'Please extract text from the file before sending or provide text data.' });
      }
    }

    if (!textData) {
      return res.status(400).json({ success: false, message: 'No text data provided for parsing.' });
    }

    const prompt = `
You are an expert medical AI parser. Your job is to read the following medical text and extract structured information into strict JSON matching this exact schema:
{
  "reportType": "LAB_REPORT" | "PRESCRIPTION" | "RADIOLOGY" | "VACCINE" | "DISCHARGE_SUMMARY" | "OTHER",
  "patientName": "string or null",
  "doctorName": "string or null",
  "hospitalName": "string or null",
  "date": "YYYY-MM-DD or null",
  "summary": "2-3 line summary of findings",
  "keyFindings": [
    { "name": "e.g. Hemoglobin", "value": "12.5", "unit": "g/dL", "normalRange": "13-17", "flag": "LOW" | "HIGH" | "NORMAL" }
  ],
  "diagnosis": ["e.g. Type 2 Diabetes"],
  "medications": [
    { "name": "Metformin", "dosage": "500mg", "frequency": "Twice daily", "duration": "30 days" }
  ],
  "followUp": "string or null"
}

Read the report carefully and extract available fields. Output ONLY valid JSON, no markdown, no backticks.

Medical Text:
"""
${textData}
"""
`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        temperature: 0.1,
        responseMimeType: "application/json",
      }
    });

    const outputText = response.text();
    const parsedJson = JSON.parse(outputText);

    return res.json({ success: true, parsedData: parsedJson });
  } catch (err) {
    console.error('AI Parse error:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
