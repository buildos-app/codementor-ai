import {defineConfig} from '@playwright/test';
export default defineConfig({
 testDir:'./tests/browser',workers:1,timeout:35_000,expect:{timeout:7000},
 use:{launchOptions:{executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome'},trace:'retain-on-failure'},
 webServer:[
  {command:'node tests/supabase-double.mjs',url:'http://127.0.0.1:55421/health',timeout:30_000},
  {command:'npm run start -- --hostname 127.0.0.1 --port 55531',url:'http://127.0.0.1:55531/setup',timeout:30_000,env:{NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:55421',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'test-key',GEMINI_API_KEY:'',GEMINI_MODEL:''}},
  {command:'npm run start -- --hostname 127.0.0.1 --port 55533',url:'http://127.0.0.1:55533/setup',timeout:30_000,env:{NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:55421',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'test-key',GEMINI_API_KEY:'fixture-only',GEMINI_MODEL:'gemini-fixture',NODE_OPTIONS:'--import=./tests/gemini-double.mjs'}},
  {command:'npm run start -- --hostname 127.0.0.1 --port 55532',url:'http://127.0.0.1:55532/setup',timeout:30_000,env:{NEXT_PUBLIC_SUPABASE_URL:'',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'',GEMINI_API_KEY:'',GEMINI_MODEL:''}}
 ]
});
