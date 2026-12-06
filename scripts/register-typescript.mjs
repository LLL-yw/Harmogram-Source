import { registerHooks } from 'node:module';

// Keep production imports compatible with DevEco's TypeScript resolver.
// Node 24 can strip TS types; this hook only resolves extensionless local imports.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  }
});
