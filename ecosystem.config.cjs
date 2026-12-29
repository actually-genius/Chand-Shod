module.exports = {
  apps: [
    {
      name: 'chand-shod',
      script: 'src/server.ts',
      interpreter: 'bun',
      cwd: __dirname,
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production',
        PORT: 1718,
      },
    },
  ],
};
