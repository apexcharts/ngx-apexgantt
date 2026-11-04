# Contributing to ngx-apexgantt

Thank you for considering contributing to ngx-apexgantt! We welcome contributions from the community.

## How to Contribute

### Reporting Bugs

If you find a bug, please open an issue with:

- A clear title and description
- Steps to reproduce the issue
- Expected vs actual behavior
- Angular version and ngx-apexgantt version
- Code samples or screenshots if applicable

### Suggesting Enhancements

Enhancement suggestions are welcome! Please open an issue with:

- A clear title and description
- Explanation of why this enhancement would be useful
- Examples of how it would work

### Pull Requests

1. Fork the repository
2. Create a new branch (`git checkout -b feature/your-feature-name`)
3. Make your changes
4. Commit your changes (`git commit -am 'Add some feature'`)
5. Push to the branch (`git push origin feature/your-feature-name`)
6. Open a Pull Request

#### Pull Request Guidelines

- Follow the existing code style
- Write clear commit messages
- Update documentation if needed
- Test your changes thoroughly
- Keep pull requests focused on a single feature/fix

## Development Setup

```bash
# clone the repository
git clone https://github.com/your-username/ngx-apexgantt.git
cd ngx-apexgantt

# install dependencies
npm install

# build the library
npm run build

# watch mode for development
npm run watch
```

## Code Style

- Use TypeScript strict mode
- Follow Angular style guide
- Use meaningful variable and function names
- Add comments for complex logic
- Keep functions small and focused

## Testing

The specs live in the demo app (`demo/src/app/*.spec.ts`) and compile the library straight from `src/`, so the library does not need building first:

```bash
# from the repository root, after npm install
cd demo
npm install
npx ng test --watch=false --browsers=ChromeHeadless
```

CI runs the same specs, the library build and the demo production build on every push to `main` and on every pull request.

## Questions?

Feel free to open an issue for any questions about contributing.

Thank you for contributing! 🎉
