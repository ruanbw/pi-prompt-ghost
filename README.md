# pi-prompt-ghost

pi coding agent 的 ghost-text 下一句提示扩展：agent 结束一轮后，在空输入框里用灰色文字显示用户可能发送的下一句，按 Tab 或 → 采纳，按 Esc 忽略。

## 开发

```bash
npm install
npm run typecheck
npm test
```

本地试用：

```bash
pi -e ./src/index.ts
```

## 安装（发布后）

```bash
pi install npm:pi-prompt-ghost
```

## 参考

- Pi 扩展文档：`@earendil-works/pi-coding-agent/docs/extensions.md`
- 同类实现：`mrclrchtr/supi-prompt-suggestions`、`jcv/pi-ghost-text`
