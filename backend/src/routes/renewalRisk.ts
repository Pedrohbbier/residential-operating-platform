import { Router } from 'express';
import { RenewalRiskController } from '../controllers/RenewalRiskController';

const router = Router();

// Calculate renewal risk for all active residents of a property
router.post('/properties/:propertyId/renewal-risk/calculate', RenewalRiskController.calculate);

// Fetch latest calculated risk scores for the dashboard
router.get('/properties/:propertyId/renewal-risk', RenewalRiskController.getScores);

// Trigger a renewal event webhook for a specific resident
router.post('/properties/:propertyId/renewal-risk/:residentId/trigger', RenewalRiskController.triggerEvent);

export default router;
