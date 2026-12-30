import {metaTick} from './meta-worker.mjs';
import { createHostingerPool } from './pool.mjs';
import { createDatabaseRateLimiter } from './rate-limit.mjs';
import { createAccountHandler } from './account-handler.mjs';
import {heartbeat,growthJobs} from './growth-jobs.mjs';
import { createLeadMailer } from './lead-email.mjs';
import { createEmailDispatcher } from './email-dispatcher.mjs';
import { drainSocialPublishing } from './social-publishing.mjs';
import { runSocialRecurring } from './social-workflow.mjs';
import { runSocialReminders } from './social-reminders.mjs';
import { refreshSocialAnalytics } from './social-reports.mjs';
import { cleanSocialUploads } from './social-media.mjs';
import { renewSocialTokens } from './social-connect.mjs';
import { runAdsJobs } from './ads.mjs';
import { createBiometricWebHandler } from '../biometric/web-handler.mjs';

import {receive} from './studio-inbox.mjs';
import {recordRuns} from './operations.mjs';
import {expiryJob} from './hr-team.mjs';
let handler;
let socialQueueDown = false;

/**
 * Node-only entry loaded at request time by /api/hostinger/account when CRM_BACKEND=hostinger.
 * One shared MySQL pool per process; all settings come from private host environment values.
 */
export function getAccountHandler(env = process.env) {
  if (!handler) {
    const origin = env.HOSTINGER_APP_ORIGIN;
    if (!origin) throw new Error('hostinger-origin-not-configured');
    const pool = createHostingerPool(env);
    const sendEmail = createLeadMailer(env);
    const dispatcher = createEmailDispatcher(pool, sendEmail);
    // Keep due posts independent of long analytics and advertising syncs.
    let lastPass = 0;
    const publisher = createEmailDispatcher(pool, {fetch:globalThis.fetch,origin,env}, async (db,deps)=>{
      let ok=false;
      try {
        if(Date.now()-lastPass<60000){
          const [due]=await db.execute("SELECT id FROM hostinger_social_publish_jobs WHERE status='pending' AND run_at<=UTC_TIMESTAMP(6) ORDER BY run_at LIMIT 1");
          if(!due.length)return;
        }
        lastPass=Date.now();
        const pass=await drainSocialPublishing(db,deps);
        await heartbeat(db,'publishing',pass.enabled?'Sent '+pass.published+' · failed '+pass.failed:'Automatic posting off or key missing');
        ok=!pass.tablesMissing;
      } catch {if(!socialQueueDown)console.error('hostinger publishing unavailable')}
      socialQueueDown=!ok;
      try{await recordRuns(db,{Publishing:ok})}catch{console.error('hostinger publishing status unavailable')}
    },15000);
    const social = createEmailDispatcher(pool, { fetch: globalThis.fetch, origin }, async (db, deps) => {
      const results={};
      const monitor=async(name,run)=>{
        try{const value=await run();results[name]=!value?.tablesMissing&&value?.ready!==false;}
        catch{results[name]=false;if(!socialQueueDown)console.error("hostinger job unavailable",name);}
      };
      if(env.META_LEAD_FORMS)await monitor('Meta leads',()=>metaTick(db,env,deps.fetch));
      await monitor('Recurring tasks',()=>runSocialRecurring(db));
      await monitor('Reminders',()=>runSocialReminders(db));
      await monitor('Upload cleanup',()=>cleanSocialUploads(db));
      await monitor('Token renewal',()=>renewSocialTokens(db,{fetch:deps.fetch}));
      await monitor('Growth',()=>growthJobs(db,deps.fetch));
      await monitor('Ad sync',async()=>{
        const pass=await runAdsJobs(db,{fetch:deps.fetch});
        await heartbeat(db,'ads',pass.ready?'Sync cycle completed':'Check tables');return pass;
      });
      await monitor('Analytics',()=>refreshSocialAnalytics(db,{fetch:deps.fetch,minAgeMinutes:360}));
      await monitor('Document expiry',()=>expiryJob(db));
      try{await recordRuns(db,results)}catch{console.error('hostinger job status unavailable')}
    });
    const main = dispatcher.wrap(createAccountHandler({ pool, origin, consumeRateLimit: createDatabaseRateLimiter(pool), setupToken: env.HOSTINGER_SETUP_TOKEN ?? '', sendEmail, cronToken: env.HOSTINGER_LEAD_JOB_TOKEN ?? '', runJobs: async () => { await Promise.all([publisher.wake(),social.wake()]); } }));
    handler=req=>new URL(req.url).pathname==='/api/public/social-webhook'?receive(pool,req,env):main(req);
  }
  return handler;
}

let biometricHandler;
let biometricPool;
/** Biometric capture for standard Nitro startup; only reached when BIOMETRIC_CAPTURE=on. */
export function getBiometricHandler(env = process.env) {
  if (!biometricHandler) {
    biometricHandler = createBiometricWebHandler(() => (biometricPool ??= createHostingerPool(env)), env);
    console.log('biometric capture active (server route)');
  }
  return biometricHandler;
}
