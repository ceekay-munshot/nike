// Manual check: one tiny call with a made-up sentence. Prints only the model, the tokens, and OK or FAIL.
import { converse, bedrockConfigured, usageLine } from './lib/bedrock.mjs';

if (!bedrockConfigured()) {
  console.log('FAIL: the secret BEDROCK_API_KEY is missing. Add it in GitHub: Settings > Secrets and variables > Actions > New repository secret.');
  process.exit(1);
}
try {
  const r = await converse({ user: 'This is a made-up test sentence: "The red kite flew over the green hill." Reply with only the colour of the kite.' });
  for (const t of r.tried) console.log(`Not used: ${t.modelId} (${t.problem})`);
  console.log(`Model: ${r.modelId}`);
  console.log(`Tokens: ${usageLine(r.usage)}`);
  console.log('OK');
} catch (e) {
  for (const t of e.tried || []) console.log(`Not used: ${t.modelId} (${t.problem})`);
  console.log('FAIL');
  process.exit(1);
}
