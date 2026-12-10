#!/usr/bin/env node

const { execSync } = require('child_process');
const path = require('path');

console.log('🚀 Starting Gestus Backend...');

try {
  // Ensure we're in the correct directory
  process.chdir(__dirname);
  
  console.log('📁 Current directory:', process.cwd());
  
  // Log ALL environment variables for debug
  console.log('🔍 Environment check:');
  console.log('  - NODE_ENV:', process.env.NODE_ENV);
  console.log('  - PORT:', process.env.PORT);
  console.log('  - DATABASE_URL exists:', !!process.env.DATABASE_URL);
  console.log('  - JWT_SECRET exists:', !!process.env.JWT_SECRET);
  
  // Log all environment variables that start with DATABASE or POSTGRES
  Object.keys(process.env).forEach(key => {
    if (key.includes('DATABASE') || key.includes('POSTGRES') || key.includes('DB')) {
      const value = process.env[key];
      if (value && value.includes('://')) {
        const maskedValue = value.replace(/:\/\/[^:]+:[^@]+@/, '://***:***@');
        console.log(`  - ${key}:`, maskedValue);
      } else {
        console.log(`  - ${key}:`, value ? '***' : 'undefined');
      }
    }
  });
  
  if (process.env.DATABASE_URL) {
    const maskedUrl = process.env.DATABASE_URL.replace(/:\/\/[^:]+:[^@]+@/, '://***:***@');
    console.log('  - DATABASE_URL:', maskedUrl);
  } else {
    console.error('❌ DATABASE_URL not found! Available env vars:');
    Object.keys(process.env).forEach(key => {
      if (key.includes('DATABASE') || key.includes('POSTGRES') || key.includes('DB')) {
        console.log(`    ${key}: ${process.env[key] ? 'exists' : 'undefined'}`);
      }
    });
  }
  
  // Generate Prisma Client
  console.log('🔧 Generating Prisma Client...');
  execSync('npx prisma generate', { 
    stdio: 'inherit',
    cwd: __dirname 
  });
  
  console.log('✅ Prisma Client generated successfully');
  
  // Start the application
  console.log('🚀 Starting NestJS application...');
  execSync('node dist/src/main.js', { 
    stdio: 'inherit',
    cwd: __dirname 
  });
  
} catch (error) {
  console.error('❌ Error starting application:', error.message);
  console.error('❌ Error stack:', error.stack);
  process.exit(1);
}
