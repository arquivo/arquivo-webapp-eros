'use strict';

const unhandledExceptionLogger = require('./src/logger')('UnhandledException');

try {
  const app = require('./app');
  const port = 3000;

  app.listen(port, (err) => {
    if (err) {
      throw err; // e.g. the port is in use: crash rather than run without listening
    }
    console.log(`Arquivo.pt webapp started on port ${port}!`);
  });
} catch (err) {
  unhandledExceptionLogger.error(err.stack);
}
