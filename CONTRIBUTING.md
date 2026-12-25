# Contributing to kalkunet-core

Thank you for helping grow **kalkunet-core**! We want contributing to be fast, welcoming, and straightforward.

## How to Contribute

1. **Pick an issue** (look for `good first issue`) or open a new issue to propose a formula/utility.
2. **Fork** the repository on GitHub and clone your fork locally:
   ```bash
   git clone https://github.com/<your-username>/kalkunet-core.git
   cd kalkunet-core
   npm install
   ```
3. **Create a feature branch**:
   ```bash
   git checkout -b feat/your-formula-name
   ```
4. **Implement your change + add unit tests** in `tests/`:
   - Keep functions pure, zero-dependency, and strictly typed.
   - Validate invalid inputs (negative values, `NaN`, out-of-range parameters) with clear `Error` messages.
   - Export new public functions from `src/index.ts`.
5. **Run checks locally**:
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```
6. **Commit & open a Pull Request**:
   ```bash
   git add .
   git commit -m "feat: add <short description>"
   git push origin feat/your-formula-name
   ```
   Then open a Pull Request against `main` referencing the issue number (e.g. `Closes #12`).

## Code Style

- Use clear, descriptive TypeScript types and JSDoc comments on exported functions.
- One focused feature or fix per Pull Request so reviews stay quick.
