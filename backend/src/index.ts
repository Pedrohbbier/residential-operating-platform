import 'reflect-metadata';
import * as dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import { AppDataSource } from './config/database';
import renewalRiskRoutes from './routes/renewalRisk';
import propertiesRoutes from './routes/properties';
import { errorHandler } from './middleware/errorHandler';
import { WebhookService } from './services/WebhookService';

const app = express();
const PORT = process.env.PORT ?? 3000;

app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/v1', propertiesRoutes);
app.use('/api/v1', renewalRiskRoutes);
app.use(errorHandler);

AppDataSource.initialize()
  .then(() => {
    console.log('✓ Database connected');
    app.listen(PORT, () => {
      console.log(`✓ Server running on http://localhost:${PORT}`);
    });
    WebhookService.startRetryScheduler();
    console.log('✓ Webhook retry scheduler started');
  })
  .catch((err: unknown) => {
    console.error('✗ Database connection failed:', err);
    process.exit(1);
  });
