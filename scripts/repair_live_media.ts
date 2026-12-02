import { createClient } from '@supabase/supabase-js';
import { repairActivityMediaMetadata } from '../src/services/mediaService';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  '';

if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error(
    'Missing SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_ANON_KEY) environment variables.'
  );
}

const client = createClient(SUPABASE_URL, SUPABASE_KEY);

async function inspectAndRepairMedia() {
  console.log('--- Inspecting live activities in Supabase ---');
  const { data, error } = await client
    .from('activities')
    .select('id, title, status, media_assets');

  if (error) {
    console.error('Fetch error:', error.message);
    return;
  }

  console.log(`Retrieved ${data?.length || 0} activities.`);

  for (const act of data || []) {
    const rawAssets = Array.isArray(act.media_assets) ? act.media_assets : [];
    console.log(`\nActivity [${act.id}] (${act.status}): "${act.title}"`);
    console.log(`Current media_assets count: ${rawAssets.length}`);
    
    if (rawAssets.length > 0) {
      console.log('Raw assets:');
      for (const asset of rawAssets) {
        console.log(`  - Type: ${asset.type}, FileName: ${asset.fileName}, StoragePath: ${asset.storagePath || 'NONE'}`);
        console.log(`    URL starts with: ${asset.url ? asset.url.substring(0, 60) + '...' : 'EMPTY'}`);
      }

      const repaired = repairActivityMediaMetadata(rawAssets);
      console.log('Sanitized assets:');
      for (const asset of repaired) {
        console.log(`  - Type: ${asset.type}, StoragePath: ${asset.storagePath || 'NONE'}, URL: "${asset.url}"`);
      }
    }
  }
}

inspectAndRepairMedia().catch(console.error);
