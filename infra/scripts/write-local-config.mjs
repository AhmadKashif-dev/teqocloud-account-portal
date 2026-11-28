// Writes frontend/config.local.json from the outputs of the last `npm run deploy`, so the
// Vite dev server (`npm run dev`) can talk to the deployed API and Cognito.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const infraDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const outputsFile = join(infraDir, 'cdk-outputs.json');
const target = join(infraDir, '..', 'frontend', 'config.local.json');

if (!existsSync(outputsFile)) {
  console.error('No infra/cdk-outputs.json found. Run "npm run deploy" first.');
  process.exit(1);
}

const outputs = JSON.parse(readFileSync(outputsFile, 'utf8')).TeqoPortal;
const config = {
  region: outputs.Region,
  apiUrl: outputs.ApiUrl,
  userPoolId: outputs.UserPoolId,
  userPoolClientId: outputs.UserPoolClientId,
};
writeFileSync(target, `${JSON.stringify(config, null, 2)}\n`);
console.log(`Wrote ${target}`);
