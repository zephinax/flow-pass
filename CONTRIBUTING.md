# Contributing to FlowPass

Thanks for considering contributing to **FlowPass**!

## Development Setup

1. **Clone the repository:**
   ```bash
   git clone https://github.com/zephinax/flowpass.git
   cd flowpass
   ```
2. **Load the extension in Chrome:**
   - Open `chrome://extensions`
   - Enable **Developer mode**
   - Click **Load unpacked** and select the repository root folder
3. **Reload after edits:**
   - Click the reload icon on the FlowPass card in `chrome://extensions` after modifying `app.js`, `engine.js`, `link.js`, `stat.js`, `panel.*`, or `error-reporter.js`.

## Running Checks & Tests

Before opening a pull request, verify that all JSON files, JavaScript syntax checks, and unit tests pass (matching `.github/workflows/ci.yml`):

```bash
node -e "JSON.parse(require('fs').readFileSync('manifest.json')); JSON.parse(require('fs').readFileSync('ota-spec.json'))"
node -c app.js engine.js link.js stat.js panel.js error-reporter.js
npm test
```

## Reporting Bugs

- **From the extension:** Click the bug icon in the FlowPass popup header to open the **Report Issue on GitHub** drawer. It attaches sanitized diagnostics (no personal data or tokens).
- **On GitHub:** Open a new issue using the [Bug Report template](.github/ISSUE_TEMPLATE/bug_report.yml).

## Pull Request Guidelines

- Keep changes focused and minimal; avoid introducing external runtime dependencies.
- Maintain the zero-telemetry principle — never transmit user data or browsing activity to external servers.
- Update or add unit tests in `test/engine.test.js` when modifying `engine.js` or `error-reporter.js`.
- Use clear, descriptive commit messages (e.g., `feat: ...`, `fix: ...`, `ui: ...`).

## License

By contributing to FlowPass, you agree that your contributions will be licensed under the [GNU General Public License v3.0 (GPL-3.0)](LICENSE).
