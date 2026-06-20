import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';

// Library build with two entry points:
//   - the framework-agnostic core ("small-worlds")
//   - the react-three-fiber adapter ("small-worlds/react")
export default defineConfig(({ mode }) => {
  const isLib = mode !== 'development';

  return {
    plugins: isLib
      ? [dts({ include: ['src'], rollupTypes: false })]
      : [],
    build: {
      lib: {
        entry: {
          'small-worlds': resolve(__dirname, 'src/index.ts'),
          'small-worlds-react': resolve(__dirname, 'src/react/index.tsx'),
        },
        formats: ['es', 'cjs'],
      },
      rollupOptions: {
        // Never bundle peer deps into the library output.
        external: ['three', 'react', 'react-dom', 'react/jsx-runtime', '@react-three/fiber'],
        output: {
          globals: {
            three: 'THREE',
            react: 'React',
            'react-dom': 'ReactDOM',
            '@react-three/fiber': 'ReactThreeFiber',
          },
        },
      },
      sourcemap: true,
      target: 'es2020',
    },
    // `npm run dev` serves the example cityscape.
    root: isLib ? undefined : resolve(__dirname, 'examples/cityscape'),
  };
});
