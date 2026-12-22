import { connect } from 'inngest/connect';
if(!process.env.INNGEST_EVENT_KEY||!process.env.INNGEST_SIGNING_KEY)throw Error('Set INNGEST_EVENT_KEY and INNGEST_SIGNING_KEY in .env first.');
process.env.PORT=process.env.CLOUD_PORT||'3002';
process.env.DATA_DIR=process.env.CLOUD_DATA_DIR||'./data/cloud';
process.env.INNGEST_DEV='0';
const {inngest,functions}=await import('./workflow.js');
// The SDK retries quietly, even when Cloud rejects a function's settings. Say where to look.
const slow=setTimeout(()=>console.error('Still not connected to Inngest Cloud. Check both keys, and that every function fits the plan limits (batches hold 5 at most on the free plan).'),20000);
const connection=await connect({apps:[{client:inngest,functions}],maxWorkerConcurrency:20});
clearTimeout(slow);
console.log('Inngest Cloud worker connected. No secret values are logged.');
await import('./index.js');
await connection.closed;
// The worker has finished its last steps. Leave at once so a redeploy is not kept waiting.
process.exit(0);
