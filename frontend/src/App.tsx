import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import RenewalRiskPage from './pages/RenewalRiskPage';
import HomePage from './pages/HomePage';

export default function App(): React.ReactElement {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/properties/:propertyId/renewal-risk" element={<RenewalRiskPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
