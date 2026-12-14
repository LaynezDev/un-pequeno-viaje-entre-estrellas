import React from 'react';
import { invitationConfig } from '../config/invitationConfig';
import {
  GlobalInvitationSettings,
  resolveEventDetails,
} from '../services/invitationService';

interface WebGLFallbackProps {
  settings?: GlobalInvitationSettings;
}

/**
 * Functional visual fallback if the device/browser does not support WebGL
 */
export const WebGLFallback: React.FC<WebGLFallbackProps> = ({ settings }) => {
  const eventInfo = resolveEventDetails(settings);

  return (
    <div className="webgl-fallback">
      <div className="fallback-card">
        <p className="fallback-subtitle">{invitationConfig.projectTitle}</p>
        <h1>{invitationConfig.protagonistName}</h1>
        <h2>{invitationConfig.eventTitle}</h2>
        <p className="fallback-quote">“{invitationConfig.openingQuote}”</p>
        <hr />
        <p>
          <strong>Fecha:</strong> {eventInfo.eventDate}
        </p>
        <p>
          <strong>Sacramento del Bautismo:</strong> {eventInfo.massTime} —{' '}
          {eventInfo.massPlace} ({eventInfo.massAddress})
        </p>
        <p>
          <strong>Almuerzo de Bautizo:</strong> {eventInfo.lunchTime} —{' '}
          {eventInfo.lunchPlace} ({eventInfo.lunchAddress})
        </p>
        <p>
          <strong>Celebración de Cumpleaños:</strong> {eventInfo.partyTime} —{' '}
          {eventInfo.partyPlace} ({eventInfo.partyAddress})
        </p>
        {eventInfo.giftNoteEnabled && eventInfo.giftNoteText && (
          <p>
            <strong>🎁 {eventInfo.giftNoteTitle}:</strong>{' '}
            {eventInfo.giftNoteText}
          </p>
        )}
      </div>
    </div>
  );
};
