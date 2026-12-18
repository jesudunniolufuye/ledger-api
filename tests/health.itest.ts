import { expect, it, describe} from 'vitest';
import { app } from '../src/app.js';
import request from 'supertest';

describe("Health Test", () => {
    it("...", async ()=> {
        const res = await request(app).get('/health');
        expect(res.status).toBe(200);
        expect(res.body).toEqual({status: "ok"});
    });
});