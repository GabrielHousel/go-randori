# Go Randori
Go Randori is a local two player Go application that is designed to be mobile-friendly and easy to use. The term 'Randori' comes from Japanese martial arts and describes free-style practice, which mirrors the purpose of Go Randori.

Go Randori is programmed in TypeScript using the React Library and is tested using Vitest and Playwright.

## Features

- 9x9, 13x13 and 19x19 boards
- Configurable Komi and handicap stones
- SGF import and export
- Works offline after the first load
- Autosaves your game
- Synthesized sound effects

## Architecture


```
src/
  engine/        Game logic
  ui/
    components/  Board and settings
    hooks/
    persistence.ts   autosave to localStorage
  audio/         
  test/          Shared test helpers
tests/e2e/       Playwright tests
```

The engine has no browser dependencies, and the rules are unit tested headlessly.


## License

This project is licensed under the [MIT License](./LICENSE).
