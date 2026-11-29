"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = void 0;
const dotenv_1 = __importDefault(require("dotenv"));
const zod_1 = require("zod");
dotenv_1.default.config();
const envSchema = zod_1.z.object({
    NODE_ENV: zod_1.z.enum(['development', 'production', 'test']).default('development'),
    PORT: zod_1.z.string().default('4000').transform((val) => parseInt(val, 10)),
    FRONTEND_URL: zod_1.z.string().default('http://localhost:5173'),
    SUPABASE_URL: zod_1.z.string().default('https://mock-project.supabase.co'),
    SUPABASE_ANON_KEY: zod_1.z.string().default('mock-anon-key'),
    SUPABASE_SERVICE_ROLE_KEY: zod_1.z.string().default('mock-service-role-key'),
    RESEND_API_KEY: zod_1.z.string().default('re_mock_test_key'),
    EMAIL_FROM: zod_1.z.string().default('E-Cell NIET <tickets@mail.ecellverifies.online>'),
});
exports.env = envSchema.parse(process.env);
