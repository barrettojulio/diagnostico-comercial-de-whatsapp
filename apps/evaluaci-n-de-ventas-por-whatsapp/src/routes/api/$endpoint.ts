import { createFileRoute } from '@tanstack/react-router';
import { anyone } from 'zitejs/start';
import { classicAnswers, classicHandlers } from '../../lib/classicApi';
import { bookSlot } from '../../functions/bookSlot.functions';
import { createSession } from '../../functions/createSession.functions';
import { getSession } from '../../functions/getSession.functions';
import { getSlots } from '../../functions/getSlots.functions';
import { qualifyChat } from '../../functions/qualifyChat.functions';
import { submitDiagnostico } from '../../functions/submitDiagnostico.functions';
import { saveLeadDetails } from '../../functions/saveLeadDetails.functions';

// Classic's /api/<id> URLs, for callers outside the app. Outside callers reach the publicFn ones; a signedInFn
// answers only the app's own pages. Delete this file and src/lib/classicApi.ts once nothing calls them.
const functions = {
  createSession,
  getSession,
  bookSlot,
  getSlots,
  qualifyChat,
  submitDiagnostico,
  saveLeadDetails,
};

export const Route = createFileRoute('/api/$endpoint')({
  // The browser's bundle keeps staticData, and with it these functions, which is what keeps them in the build.
  staticData: { description: "Classic's /api/<id> URLs", classicApi: Object.keys(functions) },
  server: {
    middleware: [classicAnswers, anyone],
    handlers: classicHandlers(functions),
  },
});
