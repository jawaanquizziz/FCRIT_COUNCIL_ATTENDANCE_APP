import { app } from './app';
import { connectDatabase, disconnectDatabase } from './config/database';
import { env } from './config/env';
import { getIstTimestamp } from './utils/timezone';

async function bootstrap() {
  await connectDatabase();
  const ist = getIstTimestamp();
  console.log(`[DB] Connected to MongoDB Atlas`);

  const server = app.listen(env.PORT, () => {
    console.log(
      `[API] Student Attendance Backend running on port ${env.PORT} (${env.NODE_ENV}) | IST: ${ist.isoIst}`
    );
    console.log(`[DOCS] OpenAPI Swagger UI available at http://localhost:${env.PORT}/api/docs`);
  });

  const shutdown = async (signal: string) => {
    console.log(`[SERVER] Received ${signal}. Shutting down gracefully...`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[FATAL] Failed to start server:', err);
  process.exit(1);
});
