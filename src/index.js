#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { program } = require('commander');
const chalk = require('chalk');

// 验证结果类型
const SEVERITY = {
  ERROR: 'error',
  WARNING: 'warning',
  INFO: 'info'
};

// 验证规则
function validateSkill(filePath) {
  const results = [];

  // 检查文件是否存在
  if (!fs.existsSync(filePath)) {
    return [{
      severity: SEVERITY.ERROR,
      message: `SKILL.md 不存在: ${filePath}`
    }];
  }

  // 读取文件
  const content = fs.readFileSync(filePath, 'utf-8');

  // 提取 frontmatter
  const frontmatterMatch = content.match(/^---\n([\s\S]*?)\n---/);
  if (!frontmatterMatch) {
    results.push({
      severity: SEVERITY.ERROR,
      message: '缺少 frontmatter（必须以 --- 开始和结束）'
    });
    return results;
  }

  const frontmatter = frontmatterMatch[1];

  // 检查必需字段
  const requiredFields = ['name', 'description', 'metadata'];
  for (const field of requiredFields) {
    if (!frontmatter.includes(`${field}:`)) {
      results.push({
        severity: SEVERITY.ERROR,
        message: `缺少必需字段: ${field}`
      });
    }
  }

  // 检查 metadata 结构
  if (frontmatter.includes('metadata:')) {
    // 检查 openclaw 元素
    if (!frontmatter.includes('openclaw')) {
      results.push({
        severity: SEVERITY.ERROR,
        message: 'metadata.openclaw 缺失'
      });
    } else {
      // 检查 emoji（可能是在 JSON 里）
      if (!frontmatter.match(/"emoji"/)) {
        results.push({
          severity: SEVERITY.WARNING,
          message: 'metadata.openclaw.emoji 缺失（建议添加表情符号）'
        });
      }
      // 检查 requires
      if (!frontmatter.includes('requires')) {
        results.push({
          severity: SEVERITY.WARNING,
          message: 'metadata.openclaw.requires 缺失（建议声明依赖）'
        });
      }
    }
  }

  // 检查描述长度
  const descMatch = frontmatter.match(/description:\s*["'](.+)["']/);
  if (descMatch) {
    const description = descMatch[1];
    if (description.length < 10) {
      results.push({
        severity: SEVERITY.WARNING,
        message: 'description 太短，建议至少 10 个字符'
      });
    }
    if (description.length > 100) {
      results.push({
        severity: SEVERITY.WARNING,
        message: 'description 太长，建议不超过 100 个字符'
      });
    }
  }

  // 检查文件名
  const dirName = path.basename(path.dirname(filePath));
  const nameMatch = frontmatter.match(/name:\s*(.+)/);
  if (nameMatch) {
    const skillName = nameMatch[1].trim().replace(/["']/g, '');
    if (skillName !== dirName) {
      results.push({
        severity: SEVERITY.WARNING,
        message: `name (${skillName}) 与目录名 (${dirName}) 不匹配`
      });
    }
  }

  // 检查是否有文档内容（frontmatter 之外的内容）
  const bodyContent = content.replace(frontmatterMatch[0], '').trim();
  if (!bodyContent) {
    results.push({
      severity: SEVERITY.WARNING,
      message: 'SKILL.md 没有文档内容（建议添加使用说明）'
    });
  }

  // 如果没有任何错误，添加一个成功消息
  if (!results.some(r => r.severity === SEVERITY.ERROR)) {
    results.push({
      severity: SEVERITY.INFO,
      message: 'SKILL.md 格式正确 ✨'
    });
  }

  return results;
}

// 格式化输出
function printResults(results, verbose) {
  if (results.length === 0) {
    console.log(chalk.green('✓ 没有发现问题'));
    return true;
  }

  let hasErrors = false;

  for (const result of results) {
    switch (result.severity) {
      case SEVERITY.ERROR:
        console.log(chalk.red(`  ✗ ${result.message}`));
        hasErrors = true;
        break;
      case SEVERITY.WARNING:
        console.log(chalk.yellow(`  ⚠ ${result.message}`));
        break;
      case SEVERITY.INFO:
        if (verbose) {
          console.log(chalk.green(`  ✓ ${result.message}`));
        }
        break;
    }
  }

  return !hasErrors;
}

// 验证整个目录（查找所有 SKILL.md）
function validateDirectory(dirPath, verbose) {
  let allPassed = true;

  function walk(currentPath) {
    const files = fs.readdirSync(currentPath);

    for (const file of files) {
      const filePath = path.join(currentPath, file);
      const stat = fs.statSync(filePath);

      if (stat.isDirectory()) {
        // 跳过 node_modules
        if (file !== 'node_modules' && file !== '.git') {
          walk(filePath);
        }
      } else if (file === 'SKILL.md') {
        console.log(chalk.cyan(`\n验证: ${filePath}`));
        const results = validateSkill(filePath);
        const passed = printResults(results, verbose);
        if (!passed) allPassed = false;
      }
    }
  }

  walk(dirPath);
  return allPassed;
}

// CLI 配置
program
  .name('claw-validate')
  .description('OpenClaw 技能验证器')
  .version('1.0.0');

program
  .argument('[path]', 'SKILL.md 文件路径或包含技能的目录', '.')
  .option('-v, --verbose', '显示详细信息')
  .action((path, options) => {
    const targetPath = path;

    if (fs.statSync(targetPath).isDirectory()) {
      console.log(chalk.cyan('🔍 验证目录中的所有 SKILL.md...\n'));
      const allPassed = validateDirectory(targetPath, options.verbose);
      
      console.log(chalk.cyan('\n' + '='.repeat(50)));
      if (allPassed) {
        console.log(chalk.green('✓ 所有技能验证通过'));
        process.exit(0);
      } else {
        console.log(chalk.red('✗ 部分技能存在问题'));
        process.exit(1);
      }
    } else {
      // 单文件验证
      console.log(chalk.cyan(`🔍 验证: ${targetPath}\n`));
      const results = validateSkill(targetPath);
      const passed = printResults(results, options.verbose);
      
      console.log(chalk.cyan('\n' + '='.repeat(50)));
      if (passed) {
        console.log(chalk.green('✓ 验证通过'));
        process.exit(0);
      } else {
        console.log(chalk.red('✗ 验证失败'));
        process.exit(1);
      }
    }
  });

program.parse();
