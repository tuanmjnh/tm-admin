#!/usr/bin/env node

/**
 * Image Support Validation Script - Simplified
 * Checks all .vue files for proper getImage() usage
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

class ImageValidator {
  constructor() {
    this.results = {
      total: 0,
      checked: 0,
      success: 0,
      warnings: 0,
      files: []
    };
  }

  getAllVueFiles(dir) {
    const files = [];
    
    const walk = (currentPath) => {
      try {
        const entries = fs.readdirSync(currentPath, { withFileTypes: true });
        
        entries.forEach(entry => {
          const fullPath = path.join(currentPath, entry.name);
          
          if (entry.isDirectory()) {
            walk(fullPath);
          } else if (entry.name.endsWith('.vue')) {
            files.push(fullPath);
          }
        });
      } catch (e) {
        // Skip inaccessible directories
      }
    };
    
    if (fs.existsSync(dir)) {
      walk(dir);
    }
    return files;
  }

  analyzeFile(filePath) {
    const relativePath = path.relative('.', filePath);
    const content = fs.readFileSync(filePath, 'utf-8');
    
    const hasImages = content.includes(':src=') || 
                     content.includes('<img') || 
                     content.includes('NuxtImg') || 
                     content.includes('UAvatar');
    
    if (!hasImages) {
      return null;
    }

    this.results.checked++;
    
    const hasGetImage = content.includes('getImage(');
    
    if (hasGetImage) {
      this.results.success++;
      return { path: relativePath, status: 'ok' };
    } else {
      this.results.warnings++;
      return { path: relativePath, status: 'warn' };
    }
  }

  validate() {
    console.log('\n🔍 Image Support Validation\n');
    
    const basePath = path.join(__dirname, '..');
    const pagesDir = path.join(basePath, 'app/pages');
    const componentsDir = path.join(basePath, 'app/components');
    
    console.log(`📁 Scanning for .vue files...`);
    
    const allFiles = [
      ...this.getAllVueFiles(pagesDir),
      ...this.getAllVueFiles(componentsDir)
    ];

    this.results.total = allFiles.length;
    
    console.log(`📊 Found ${allFiles.length} .vue files\n`);
    
    let filesWithImages = 0;
    
    allFiles.forEach(file => {
      const result = this.analyzeFile(file);
      if (result) {
        filesWithImages++;
        if (result.status === 'ok') {
          console.log(`  ✅ ${result.path}`);
        } else {
          console.log(`  ⚠️  ${result.path} (has images but no getImage)`);
        }
      }
    });

    console.log('\n---\n');
    console.log('📊 Summary:');
    console.log(`  Total files:         ${allFiles.length}`);
    console.log(`  Files with images:   ${filesWithImages}`);
    console.log(`  ✅ Using getImage():  ${this.results.success}`);
    console.log(`  ⚠️  Potential issues: ${this.results.warnings}`);
    
    const passRate = this.results.checked > 0
      ? ((this.results.success / this.results.checked) * 100).toFixed(1)
      : 0;
    
    console.log(`\n✨ Pass Rate: ${passRate}%\n`);

    if (this.results.warnings === 0) {
      console.log('✅ All image-handling code looks good!\n');
    } else {
      console.log('💡 Tip: Use getImage(imageData) to safely handle string URLs and object formats\n');
    }
  }
}

const validator = new ImageValidator();
validator.validate();
