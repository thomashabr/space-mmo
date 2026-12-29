import { defineConfig } from 'vite'

export default defineConfig({
  server: { port: 3020, strictPort: true },
  preview: { port: 3021, strictPort: true },
  build: {
    target: 'es2022',
    // Three.js rarely changes and the game does all the time, so returning players download only the game again.
    // The rules and the pictures come in files of their own, which browsers can prepare side by side.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules/ },
            { name: 'rules', test: /src\/(sim|content)\// },
            { name: 'render', test: /src\/render\// },
          ],
        },
      },
    },
    // Three.js alone exceeds the default limit.
    chunkSizeWarningLimit: 700,
  },
})
