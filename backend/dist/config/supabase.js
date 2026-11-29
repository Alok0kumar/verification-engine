"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSupabase = getSupabase;
const supabase_js_1 = require("@supabase/supabase-js");
const env_js_1 = require("./env.js");
let supabaseClient = null;
function getSupabase() {
    if (!env_js_1.env.SUPABASE_URL ||
        env_js_1.env.SUPABASE_URL.includes('mock') ||
        !env_js_1.env.SUPABASE_SERVICE_ROLE_KEY ||
        env_js_1.env.SUPABASE_SERVICE_ROLE_KEY.includes('mock')) {
        return null;
    }
    if (!supabaseClient) {
        supabaseClient = (0, supabase_js_1.createClient)(env_js_1.env.SUPABASE_URL, env_js_1.env.SUPABASE_SERVICE_ROLE_KEY, {
            auth: {
                autoRefreshToken: false,
                persistSession: false
            }
        });
    }
    return supabaseClient;
}
