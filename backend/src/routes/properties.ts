import { Router } from 'express';
import { PropertiesController } from '../controllers/PropertiesController';

const router = Router();

router.get('/properties', PropertiesController.list);

export default router;
