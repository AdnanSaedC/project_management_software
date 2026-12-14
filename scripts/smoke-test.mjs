// Full API smoke test. Run with: node scripts/smoke-test.mjs
// Requires the server to be running on BASE_URL and MONGO_URL to point to the same db.
import "dotenv/config";
import mongoose from "mongoose";
import crypto from "crypto";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const stamp = Date.now().toString().slice(-6);
const A = { email: `admin${stamp}@test.com`, username: `admin${stamp}`, password: "Password123" };
const B = { email: `member${stamp}@test.com`, username: `member${stamp}`, password: "Password123" };
const C = { email: `outsider${stamp}@test.com`, username: `outsider${stamp}`, password: "Password123" };

let pass = 0, fail = 0;
const results = [];
const failures = [];

async function call(method, path, { token, body, raw } = {}) {
    const headers = {};
    let payload;
    if (raw !== undefined) {
        headers["Content-Type"] = raw.type;
        payload = raw.body;
    } else if (body !== undefined) {
        headers["Content-Type"] = "application/json";
        payload = JSON.stringify(body);
    }
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(BASE + path, { method, headers, body: payload });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { json = text; }
    return { status: res.status, body: json, headers: res.headers };
}

function check(name, got, expected, extra) {
    const ok = Array.isArray(expected) ? expected.includes(got.status) : got.status === expected;
    if (ok) { pass++; results.push(`PASS  ${name}  -> ${got.status}`); }
    else {
        fail++;
        results.push(`FAIL  ${name}  -> ${got.status} (expected ${expected})`);
        failures.push({ name, status: got.status, expected, body: got.body });
    }
    if (extra && !extra(got)) {
        fail++;
        const m = `FAIL  ${name} assertion failed`;
        results.push(m);
        failures.push({ name: name + " (assertion)", status: got.status, body: got.body });
    }
    return got;
}

function log(...a) { console.log(...a); }

async function run() {
    // ---------- health ----------
    let r = await call("GET", "/api/v1/healthcheck");
    check("GET healthcheck", r, 200);
    r = await call("GET", "/");
    check("GET /", r, 200);
    r = await call("GET", "/does-not-exist");
    check("GET unknown route -> json 404", r, 404);

    // ---------- auth: register ----------
    r = await call("POST", "/api/v1/auth/register", { body: A });
    check("POST register A", r, 200);
    check("register A returns user, no password", r, 200, (x) => x.body?.data?.user && x.body.data.user.password === undefined);

    r = await call("POST", "/api/v1/auth/register", { body: B });
    check("POST register B", r, 200);
    r = await call("POST", "/api/v1/auth/register", { body: C });
    check("POST register C", r, 200);

    r = await call("POST", "/api/v1/auth/register", { body: A });
    check("POST register duplicate -> 409", r, 409);
    r = await call("POST", "/api/v1/auth/register", { body: { email: "bad", username: "x", password: "" } });
    check("POST register invalid -> 422", r, 422);

    // ---------- auth: login ----------
    r = await call("POST", "/api/v1/auth/login", { body: { email: A.email, password: A.password } });
    check("POST login A", r, 200, (x) => !!x.body?.data?.accessToken && !!x.body?.data?.refreshToken);
    const tokenA = r.body?.data?.accessToken;
    const refreshA = r.body?.data?.refreshToken;

    r = await call("POST", "/api/v1/auth/login", { body: { email: A.email, password: "wrong-password" } });
    check("POST login wrong password -> 400", r, 400);

    r = await call("POST", "/api/v1/auth/login", { body: { email: "nobody@test.com", password: "x" } });
    check("POST login unknown user -> 400", r, 400);

    r = await call("POST", "/api/v1/auth/login", { body: { email: "not-an-email" } });
    check("POST login invalid payload -> 422", r, 422);

    r = await call("GET", "/api/v1/auth/current-user");
    check("GET current-user without token -> 401", r, 401);

    r = await call("GET", "/api/v1/auth/current-user", { token: tokenA });
    check("GET current-user with token", r, 200, (x) => x.body?.data?.email === A.email);

    // ---------- auth: access token via header works even with garbage prefix ----------
    r = await call("GET", "/api/v1/auth/current-user", { token: "totally.invalid.token" });
    check("GET current-user bad token -> 401", r, 401);

    // ---------- auth: refresh ----------
    r = await call("POST", "/api/v1/auth/refresh-token", { body: { refreshToken: refreshA } });
    check("POST refresh-token (body)", r, 200, (x) => !!x.body?.data?.accessToken);

    r = await call("POST", "/api/v1/auth/refresh-token", { body: { refreshToken: "nope" } });
    check("POST refresh-token invalid -> 401", r, 401);

    // ---------- auth: email verification (seed a known token directly in db) ----------
    const usernameA = A.username;
    const plainVerify = "verify-" + stamp;
    const hashedVerify = crypto.createHash("sha256").update(plainVerify).digest("hex");
    await mongoose.connect(process.env.MONGO_URL);
    await mongoose.connection.collection("users").updateOne(
        { username: usernameA },
        { $set: { emailVerificationToken: hashedVerify, emailVerificationExpiry: new Date(Date.now() + 20 * 60 * 1000) } }
    );
    r = await call("GET", `/api/v1/auth/verify-email/${plainVerify}`);
    check("GET verify-email valid token", r, 200);
    r = await call("GET", "/api/v1/auth/verify-email/nonsense");
    check("GET verify-email invalid token -> 400", r, 400);

    // ---------- auth: resend verification (A is verified now -> 409, B is not -> 200) ----------
    r = await call("POST", "/api/v1/auth/resend-email-verification", { token: tokenA });
    check("POST resend-verification verified user -> 409", r, 409);

    let rB = await call("POST", "/api/v1/auth/login", { body: { email: B.email, password: B.password } });
    check("POST login B", rB, 200);
    const tokenB = rB.body?.data?.accessToken;
    const userBId = rB.body?.data?.user?._id;
    const userCId = (await call("POST", "/api/v1/auth/login", { body: { email: C.email, password: C.password } })).body?.data?.user?._id;
    const tokenC = (await call("POST", "/api/v1/auth/login", { body: { email: C.email, password: C.password } })).body?.data?.accessToken;

    r = await call("POST", "/api/v1/auth/resend-email-verification", { token: tokenB });
    check("POST resend-verification unverified user", r, 200);

    // ---------- auth: forgot / reset password ----------
    r = await call("POST", "/api/v1/auth/forgot-password", { body: { email: A.email } });
    check("POST forgot-password existing user", r, 200);
    r = await call("POST", "/api/v1/auth/forgot-password", { body: { email: "ghost@test.com" } });
    check("POST forgot-password unknown -> 404", r, 404);
    r = await call("POST", "/api/v1/auth/forgot-password", { body: {} });
    check("POST forgot-password no email -> 422", r, 422);

    const plainReset = "reset-" + stamp;
    const hashedReset = crypto.createHash("sha256").update(plainReset).digest("hex");
    await mongoose.connection.collection("users").updateOne(
        { username: usernameA },
        { $set: { forgotPasswordToken: hashedReset, forgotPasswordExpiry: new Date(Date.now() + 20 * 60 * 1000) } }
    );
    r = await call("POST", `/api/v1/auth/reset-password/${plainReset}`, { body: { newPassword: "NewPassword123" } });
    check("POST reset-password valid", r, 200);
    r = await call("POST", "/api/v1/auth/login", { body: { email: A.email, password: "NewPassword123" } });
    check("POST login with reset password", r, 200);
    const tokenA2 = r.body?.data?.accessToken;

    // ---------- auth: change password ----------
    r = await call("POST", "/api/v1/auth/change-password", { token: tokenA2, body: { oldPassword: "wrong", newPassword: "Another123" } });
    check("POST change-password wrong old -> 400", r, 400);
    r = await call("POST", "/api/v1/auth/change-password", { token: tokenA2, body: { oldPassword: "NewPassword123", newPassword: A.password } });
    check("POST change-password valid", r, 200);
    r = await call("POST", "/api/v1/auth/login", { body: { email: A.email, password: A.password } });
    check("POST login after change-password", r, 200);
    const tokenA3 = r.body?.data?.accessToken;

    // ---------- projects ----------
    r = await call("POST", "/api/v1/project", { token: tokenA3, body: { name: "Project " + stamp, description: "first project" } });
    check("POST create project", r, 201, (x) => !!x.body?.data?._id);
    const projectId = r.body?.data?._id;

    r = await call("POST", "/api/v1/project", { token: tokenA3, body: { name: "Project " + stamp, description: "duplicate" } });
    check("POST create project duplicate name -> 409", r, 409);
    r = await call("POST", "/api/v1/project", { token: tokenA3, body: { name: "" } });
    check("POST create project invalid -> 422", r, 422);

    r = await call("GET", "/api/v1/project", { token: tokenA3 });
    check("GET list projects", r, 200, (x) => Array.isArray(x.body?.data) && x.body.data.some((p) => p.project?._id === projectId));
    check("GET list projects has member count", r, 200, (x) => x.body.data.find((p) => p.project?._id === projectId)?.project?.members === 1);

    r = await call("GET", `/api/v1/project/${projectId}`, { token: tokenA3 });
    check("GET project by id", r, 200, (x) => x.body?.data?.name === "Project " + stamp);

    r = await call("GET", `/api/v1/project/${projectId}`, { token: tokenC });
    check("GET project as outsider -> 403", r, 403);

    r = await call("PUT", `/api/v1/project/${projectId}`, { token: tokenA3, body: { name: "Project " + stamp, description: "updated desc" } });
    check("PUT update project", r, 200, (x) => x.body?.data?.description === "updated desc");

    r = await call("GET", `/api/v1/project/${projectId}/members`, { token: tokenA3 });
    check("GET project members", r, 200, (x) => Array.isArray(x.body?.data) && x.body.data.length === 1);
    check("GET project members returns user object", r, 200, (x) => !!x.body.data[0]?.user?.username);

    r = await call("POST", `/api/v1/project/${projectId}/members`, { token: tokenA3, body: { email: B.email, role: "member" } });
    check("POST add member B", r, 201, (x) => x.body?.data?.role === "member");

    r = await call("POST", `/api/v1/project/${projectId}/members`, { token: tokenA3, body: { email: "ghost@test.com", role: "member" } });
    check("POST add unknown member -> 404", r, 404);

    r = await call("POST", `/api/v1/project/${projectId}/members`, { token: tokenA3, body: { email: C.email, role: "god" } });
    check("POST add member invalid role -> 422", r, 422);

    r = await call("PUT", `/api/v1/project/${projectId}/members/${userBId}`, { token: tokenA3, body: { newRole: "project_admin" } });
    check("PUT update member role", r, 200, (x) => x.body?.data?.role === "project_admin");
    r = await call("PUT", `/api/v1/project/${projectId}/members/${userBId}`, { token: tokenB, body: { newRole: "admin" } });
    check("PUT update member role as project_admin -> 403", r, 403);

    // ---------- tasks ----------
    r = await call("POST", `/api/v1/tasks/${projectId}`, { token: tokenA3, body: { title: "Task one", description: "do it", assignedTo: userBId, status: "todo" } });
    check("POST create task", r, 201, (x) => !!x.body?.data?._id);
    const taskId = r.body?.data?._id;

    r = await call("POST", `/api/v1/tasks/${projectId}`, { token: tokenC, body: { title: "Task by outsider" } });
    check("POST create task as outsider -> 403", r, 403);

    r = await call("POST", `/api/v1/tasks/${projectId}`, { token: tokenA3, body: { description: "no title" } });
    check("POST create task no title -> 422", r, 422);

    r = await call("GET", `/api/v1/tasks/${projectId}`, { token: tokenB });
    check("GET list tasks as member", r, 200, (x) => Array.isArray(x.body?.data) && x.body.data.length >= 1);
    check("GET list tasks populates assignee", r, 200, (x) => !!x.body.data.find((t) => t.title === "Task one")?.assignedTo?.username);

    r = await call("GET", `/api/v1/tasks/${projectId}`, { token: tokenC });
    check("GET list tasks as outsider -> 403", r, 403);

    r = await call("GET", `/api/v1/tasks/${projectId}/t/${taskId}`, { token: tokenB });
    check("GET task by id as assignee", r, 200, (x) => x.body?.data?.title === "Task one");
    check("GET task by id has subtasks array", r, 200, (x) => Array.isArray(x.body?.data?.subtasks));
    check("GET task by id populates assignedTo", r, 200, (x) => !!x.body?.data?.assignedTo?.username);

    r = await call("PUT", `/api/v1/tasks/${projectId}/t/${taskId}`, { token: tokenB, body: { title: "Task one", status: "in_progress" } });
    check("PUT update task as assignee", r, 200, (x) => x.body?.data?.status === "in_progress");
    r = await call("PUT", `/api/v1/tasks/${projectId}/t/${taskId}`, { token: tokenA3, body: { title: "Task one", status: "invalid_status" } });
    check("PUT update task invalid status -> 422", r, 422);

    // ---------- attachments ----------
    const form = new FormData();
    form.append("title", "Task with file");
    form.append("status", "todo");
    form.append("attachments", new Blob([Buffer.from("hello")], { type: "image/png" }), "note.png");
    const upRes = await fetch(`${BASE}/api/v1/tasks/${projectId}`, { method: "POST", headers: { Authorization: `Bearer ${tokenA3}` }, body: form });
    const upJson = await upRes.json().catch(() => ({}));
    const upTask = { status: upRes.status, body: upJson };
    check("POST create task with attachment", upTask, 201, (x) => Array.isArray(x.body?.data?.attachments) && x.body.data.attachments.length === 1 && !!x.body.data.attachments[0].url);
    if (upTask.body?.data?._id) await call("DELETE", `/api/v1/tasks/${projectId}/t/${upTask.body.data._id}`, { token: tokenA3 });

    // ---------- subtasks ----------
    r = await call("POST", `/api/v1/tasks/${projectId}/t/${taskId}/subtasks`, { token: tokenB, body: { title: "Sub one" } });
    check("POST create subtask as assignee", r, 201, (x) => !!x.body?.data?._id);
    const subTaskId = r.body?.data?._id;

    r = await call("POST", `/api/v1/tasks/${projectId}/t/${taskId}/subtasks`, { token: tokenA3, body: {} });
    check("POST create subtask no title -> 422", r, 422);

    r = await call("GET", `/api/v1/tasks/${projectId}/t/${taskId}`, { token: tokenA3 });
    check("GET task includes subtask", r, 200, (x) => x.body.data.subtasks.some((s) => s._id === subTaskId));
    check("GET task subtask has createdBy", r, 200, (x) => !!x.body.data.subtasks.find((s) => s._id === subTaskId)?.createdBy?.username);

    r = await call("PATCH", `/api/v1/tasks/${projectId}/st/${subTaskId}`, { token: tokenB, body: { isCompleted: true } });
    check("PATCH update subtask", r, 200, (x) => x.body?.data?.isCompleted === true);
    r = await call("PATCH", `/api/v1/tasks/${projectId}/st/${subTaskId}`, { token: tokenB, body: { isCompleted: "notbool" } });
    check("PATCH update subtask invalid -> 422", r, 422);
    r = await call("PATCH", `/api/v1/tasks/${projectId}/st/${subTaskId}`, { token: tokenC, body: { isCompleted: true } });
    check("PATCH update subtask as outsider -> 403", r, 403);

    r = await call("DELETE", `/api/v1/tasks/${projectId}/st/${subTaskId}`, { token: tokenB });
    check("DELETE subtask as creator", r, 200);

    // ---------- task delete + project delete ----------
    r = await call("DELETE", `/api/v1/tasks/${projectId}/t/${taskId}`, { token: tokenB });
    check("DELETE task as project_admin", r, 200);
    r = await call("GET", `/api/v1/tasks/${projectId}/t/${taskId}`, { token: tokenA3 });
    check("GET deleted task -> 404", r, 404);

    r = await call("DELETE", `/api/v1/project/${projectId}`, { token: tokenB });
    check("DELETE project as project_admin -> 403", r, 403);
    r = await call("DELETE", `/api/v1/project/${projectId}`, { token: tokenA3 });
    check("DELETE project as admin", r, 200);

    // ---------- remove member on a fresh project ----------
    r = await call("POST", "/api/v1/project", { token: tokenA3, body: { name: "Project2 " + stamp, description: "second" } });
    const projectId2 = r.body?.data?._id;
    check("POST create project 2", r, 201);
    await call("POST", `/api/v1/project/${projectId2}/members`, { token: tokenA3, body: { email: B.email, role: "member" } });
    r = await call("DELETE", `/api/v1/project/${projectId2}/members/${userBId}`, { token: tokenA3 });
    check("DELETE remove member", r, 200);
    r = await call("GET", `/api/v1/project/${projectId2}/members`, { token: tokenA3 });
    check("GET members after removal", r, 200, (x) => x.body.data.length === 1 && !x.body.data.some((m) => m.user?._id === userBId));
    await call("DELETE", `/api/v1/project/${projectId2}`, { token: tokenA3 });

    // ---------- logout ----------
    const loginResp = await call("POST", "/api/v1/auth/login", { body: { email: A.email, password: A.password } });
    const tok = loginResp.body?.data?.accessToken;
    r = await call("POST", "/api/v1/auth/logout", { token: tok });
    check("POST logout", r, 200);

    await mongoose.disconnect();
}

run()
    .catch((e) => { console.error("TEST CRASH:", e); fail++; })
    .finally(async () => {
        console.log("\n================ RESULTS ================");
        for (const line of results) console.log(line);
        console.log(`\n${pass} passed, ${fail} failed`);
        if (failures.length) {
            console.log("\n================ FAILURE DETAILS ================");
            for (const f of failures) {
                console.log(`\n--- ${f.name} (expected ${f.expected}, got ${f.status}) ---`);
                console.log(JSON.stringify(f.body, null, 2)?.slice(0, 1200));
            }
        }
        process.exit(fail ? 1 : 0);
    });
