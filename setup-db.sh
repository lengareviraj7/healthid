#!/usr/bin/env bash
# HealthID India — One-command DB setup script
# Usage: bash setup-db.sh [your_postgres_password]
set -e

PASSWORD="${1:-}"
DB=healthid_india
DIR="$(cd "$(dirname "$0")" && pwd)"

echo "🔧 HealthID India — Database Setup"
echo "Database: $DB"
echo ""

# Build psql connection args
if [ -n "$PASSWORD" ]; then
  export PGPASSWORD="$PASSWORD"
fi

# Create database if not exists
echo "📦 Creating database '$DB'..."
createdb "$DB" 2>/dev/null && echo "   ✅ Database created" || echo "   ℹ️  Database already exists"

# Run schema
echo "📐 Applying schema..."
psql "$DB" -f "$DIR/backend/db/schema.sql"

# Run seed
echo "🌱 Seeding demo data..."
psql "$DB" -f "$DIR/backend/db/seed.sql"

echo ""
echo "✅ Database setup complete!"
echo ""
echo "🚀 To start the server:"
echo "   cd backend && npm install && node server.js"
echo ""
echo "🌐 Then open: http://localhost:3001"
