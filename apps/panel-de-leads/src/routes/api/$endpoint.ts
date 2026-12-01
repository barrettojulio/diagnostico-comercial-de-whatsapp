import { createFileRoute } from '@tanstack/react-router';
import { signedIn } from 'zitejs/start';
import { classicAnswers, classicHandlers } from '../../lib/classicApi';
import { addActivity } from '../../functions/addActivity.functions';
import { listActivity } from '../../functions/listActivity.functions';
import { listLeads } from '../../functions/listLeads.functions';
import { updateLead } from '../../functions/updateLead.functions';

// Classic's /api/<id> URLs, for callers outside the app. Outside callers reach the publicFn ones; a signedInFn
// answers only the app's own pages. Delete this file and src/lib/classicApi.ts once nothing calls them.
const functions = {
  addActivity,
  listActivity,
  listLeads,
  updateLead,
};

export const Route = createFileRoute('/api/$endpoint')({
  // The browser's bundle keeps staticData, and with it these functions, which is what keeps them in the build.
  staticData: { description: "Classic's /api/<id> URLs", classicApi: Object.keys(functions) },
  server: {
    middleware: [classicAnswers, signedIn],
    handlers: classicHandlers(functions),
  },
});
