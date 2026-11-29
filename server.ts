import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { generateGovernedAdvisory } from './server/gemini.ts';
import {
  DomainError,
  fromCents,
  signSessionToken,
  store,
  toCents,
  verifySessionToken,
} from './server/store.ts';
import type { SyntheticUser } from './server/types.ts';
import { assertRuntimeSecurityConfig, isDemoAuthEnabled } from './server/security/auth-policy.ts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

interface AuthedRequest extends Request {
  correlationId: string;
  authUser?: SyntheticUser;
}

function sendDomainError(
  res: Response,
  err: unknown,
  correlationId: string
): void {
  if (err instanceof DomainError) {
    res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        correlationId,
        details: err.details,
      },
    });
    return;
  }
  const message =
    err instanceof Error ? err.message : 'Unexpected server error occurred.';
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message,
      correlationId,
      details: [],
    },
  });
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  try {
    const authHeader = req.header('authorization') || '';
    const match = /^Bearer\s+(.+)$/i.exec(authHeader);
    if (!match) {
      throw new DomainError(
        401,
        'TENANT_SCOPE_REQUIRED',
        'Missing Authorization: Bearer session token.'
      );
    }
    const payload = verifySessionToken(match[1].trim());
    req.authUser = store.getActiveUser(payload.userId, payload.tenantId);
    next();
  } catch (err) {
    sendDomainError(res, err, req.correlationId);
  }
}

async function startServer() {
  // No production identity provider has been selected or wired. Fail closed.
  assertRuntimeSecurityConfig(process.env, false);
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.use((req: Request, res: Response, next: NextFunction) => {
    const authedReq = req as AuthedRequest;
    const incomingCorr = req.header('x-correlation-id');
    authedReq.correlationId =
      incomingCorr && incomingCorr.trim().length > 0
        ? incomingCorr.trim()
        : `syn-corr-${crypto.randomUUID().slice(0, 8)}`;
    res.setHeader('X-Correlation-Id', authedReq.correlationId);
    next();
  });

  // Health & Readiness (SPR0-010)
  app.get('/healthz', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'schoolos-kenya-modular-monolith',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/readyz', (_req, res) => {
    res.json({
      status: 'ready',
      checks: {
        authoritativeStore: 'up',
        outboxPipeline: 'up',
        syntheticPolicy: 'enforced',
        aiKeyConfigured: Boolean(
          process.env.GEMINI_API_KEY &&
            process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
        ),
      },
    });
  });

  // Public catalog of synthetic OIDC test personas (no secrets, synthetic fixtures only)
  app.get('/api/v1/auth/personas', (_req, res) => {
    if (!isDemoAuthEnabled(process.env)) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Demo authentication is disabled.' } });
      return;
    }
    res.json({
      tenants: store.state.tenants,
      personas: store.state.users.map((u) => ({
        id: u.id,
        tenantId: u.tenantId,
        email: u.email,
        fullName: u.fullName,
        role: u.role,
        roleLabel: u.roleLabel,
        assignedClassIds: u.assignedClassIds,
        linkedLearnerIds: u.linkedLearnerIds ?? [],
      })),
    });
  });

  // Synthetic OIDC Session Exchange (SPR0-006)
  app.post('/api/v1/auth/session', (req: Request, res: Response) => {
    const authedReq = req as AuthedRequest;
    if (!isDemoAuthEnabled(process.env)) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Demo authentication is disabled.' } });
      return;
    }
    try {
      const { userId } = req.body as { userId?: string };
      const targetUser =
        store.state.users.find((u) => u.id === userId) || store.state.users[0];
      if (!targetUser || targetUser.status !== 'ACTIVE') {
        throw new DomainError(401, 'TENANT_SCOPE_REQUIRED', 'Invalid synthetic persona.');
      }
      const tenant = store.state.tenants.find((t) => t.id === targetUser.tenantId);
      const token = signSessionToken({
        userId: targetUser.id,
        tenantId: targetUser.tenantId,
        role: targetUser.role,
        iat: Date.now(),
        exp: Date.now() + 8 * 60 * 60 * 1000,
      });

      store.appendAudit({
        tenantId: targetUser.tenantId,
        actorType: 'USER',
        actorId: targetUser.id,
        actorRole: targetUser.role,
        action: 'OIDC_SESSION_ISSUED',
        entityType: 'USER',
        entityId: targetUser.id,
        correlationId: authedReq.correlationId,
        reasonCode: 'SYNTHETIC_OIDC_SIGNIN',
        beforeState: {},
        afterState: { role: targetUser.role, tenantId: targetUser.tenantId },
        sensitivityClass: 'SECURITY_AUDIT',
        summary: `Issued scoped session for ${targetUser.fullName} under ${tenant?.name}.`,
      });

      res.json({
        token,
        user: targetUser,
        tenant,
      });
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  // Reset synthetic demo fixture
  app.post('/api/v1/demo/reset', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    if (!isDemoAuthEnabled(process.env)) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Demo mode is disabled.' } });
      return;
    }
    store.resetDemoState();
    res.json({ reset: true, correlationId: authedReq.correlationId });
  });

  // GET /api/v1/me
  app.get('/api/v1/me', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    const user = authedReq.authUser!;
    const tenant = store.state.tenants.find((t) => t.id === user.tenantId);
    res.json({
      user,
      tenant,
      schools: store.listSchools(user),
    });
  });

  // Schools
  app.get('/api/v1/schools', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    res.json({ items: store.listSchools(authedReq.authUser!) });
  });

  app.post('/api/v1/schools', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const created = store.createSchool(
        authedReq.authUser!,
        req.body,
        authedReq.correlationId
      );
      res.status(201).json(created);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  // Learners & Enrolment
  app.get('/api/v1/learners', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const items = store.listLearners(authedReq.authUser!, authedReq.correlationId);
      const classes = store.state.classes.filter(
        (c) => c.tenantId === authedReq.authUser!.tenantId
      );
      res.json({ items, classes });
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.get('/api/v1/learners/:id', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const learner = store.getLearnerById(
        authedReq.authUser!,
        String(req.params.id),
        authedReq.correlationId
      );
      res.json(learner);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/learners', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const created = store.createLearner(
        authedReq.authUser!,
        req.body,
        authedReq.correlationId
      );
      res.status(201).json(created);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  // Attendance & Discrepancy (LPA-001..009)
  app.get('/api/v1/attendance/overview', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const user = authedReq.authUser!;
      store.requirePermission(user, 'attendance.read', authedReq.correlationId, 'ATTENDANCE', 'LIST');
      const classes = store.state.classes.filter((c) => c.tenantId === user.tenantId);
      const registers = store.state.registers.filter((r) => r.tenantId === user.tenantId);
      const exceptions = store.state.attendanceExceptions.filter(
        (e) => e.tenantId === user.tenantId
      );
      const learners = store.listLearners(user, authedReq.correlationId);
      const subjectAttendance = store.state.subjectAttendance.filter(
        (s) => s.tenantId === user.tenantId
      );
      const assessments = store.state.assessments.filter((a) => a.tenantId === user.tenantId);
      res.json({ classes, registers, exceptions, learners, subjectAttendance, assessments });
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/attendance/subject-events', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const recorded = store.recordSubjectAttendanceBatch(
        authedReq.authUser!,
        req.body,
        authedReq.correlationId
      );
      res.status(201).json({ items: recorded });
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/attendance/registers', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const { classId, sessionDate, sessionCode } = req.body as {
        classId: string;
        sessionDate: string;
        sessionCode: 'MORNING' | 'AFTERNOON';
      };
      const reg = store.openOrGetRegister(
        authedReq.authUser!,
        classId,
        sessionDate || '2026-11-28',
        sessionCode || 'MORNING',
        authedReq.correlationId
      );
      res.json(reg);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post(
    '/api/v1/attendance/registers/:id/events',
    requireAuth as express.RequestHandler,
    (req, res) => {
      const authedReq = req as AuthedRequest;
      try {
        const { learnerId, code, note } = req.body as {
          learnerId: string;
          code: 'PRESENT' | 'LATE' | 'AUTHORISED_ABSENCE' | 'EARLY_DEPARTURE';
          note?: string;
        };
        const reg = store.recordAttendanceEvent(
          authedReq.authUser!,
          String(req.params.id),
          learnerId,
          code,
          note,
          authedReq.correlationId
        );
        res.json(reg);
      } catch (err) {
        sendDomainError(res, err, authedReq.correlationId);
      }
    }
  );

  app.post(
    '/api/v1/attendance/registers/:id/submit',
    requireAuth as express.RequestHandler,
    (req, res) => {
      const authedReq = req as AuthedRequest;
      try {
        const reg = store.submitRegister(
          authedReq.authUser!,
          String(req.params.id),
          authedReq.correlationId
        );
        res.json(reg);
      } catch (err) {
        sendDomainError(res, err, authedReq.correlationId);
      }
    }
  );

  app.post(
    '/api/v1/attendance/exceptions/:id/resolve',
    requireAuth as express.RequestHandler,
    (req, res) => {
      const authedReq = req as AuthedRequest;
      try {
        const { resolutionNote } = req.body as { resolutionNote: string };
        const exc = store.resolveAttendanceException(
          authedReq.authUser!,
          String(req.params.id),
          resolutionNote,
          authedReq.correlationId
        );
        res.json(exc);
      } catch (err) {
        sendDomainError(res, err, authedReq.correlationId);
      }
    }
  );

  // Finance, Payments, Allocations, Ledger, Bookkeeping & DSFC
  app.get('/api/v1/finance/overview', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const user = authedReq.authUser!;
      store.requirePermission(user, 'finance.read', authedReq.correlationId, 'FINANCE', 'OVERVIEW');
      const tId = user.tenantId;
      res.json({
        feeSchedules: store.state.feeSchedules.filter((f) => f.tenantId === tId),
        invoices: store.state.invoices.filter((i) => i.tenantId === tId),
        paymentIntents: store.state.paymentIntents.filter((p) => p.tenantId === tId),
        webhookInbox: store.state.webhookInbox.filter((w) => w.tenantId === tId),
        receipts: store.state.receipts.filter((r) => r.tenantId === tId),
        settlementLines: store.state.settlementLines.filter((s) => s.tenantId === tId),
        journals: store.state.journals.filter((j) => j.tenantId === tId),
        refundRequests: store.state.refundRequests.filter((r) => r.tenantId === tId),
        dailyCloses: store.state.dailyCloses.filter((d) => d.tenantId === tId),
        voteheads: store.state.voteheads.filter((v) => v.tenantId === tId),
        feeWriteOffs: store.state.feeWriteOffs.filter((w) => w.tenantId === tId),
        bankAccounts: store.state.bankAccounts.filter((b) => b.tenantId === tId),
        paymentChannels: store.state.paymentChannels.filter((c) => c.tenantId === tId),
        suppliers: store.state.suppliers.filter((s) => s.tenantId === tId),
        supplierPayments: store.state.supplierPayments.filter((p) => p.tenantId === tId),
        bookkeeping: store.getBookkeepingSummary(tId),
      });
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/finance/voteheads', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const created = store.createVotehead(authedReq.authUser!, req.body, authedReq.correlationId);
      res.status(201).json(created);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/finance/fee-schedules', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const created = store.createFeeSchedule(authedReq.authUser!, req.body, authedReq.correlationId);
      res.status(201).json(created);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/finance/write-offs', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const created = store.createFeeWriteOff(authedReq.authUser!, req.body, authedReq.correlationId);
      res.status(201).json(created);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/finance/write-offs/:id/decision', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const { decision, decisionNote } = req.body as {
        decision: 'APPROVED' | 'REJECTED';
        decisionNote?: string;
      };
      const updated = store.decideFeeWriteOff(
        authedReq.authUser!,
        String(req.params.id),
        decision,
        decisionNote || '',
        authedReq.correlationId
      );
      res.json(updated);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/finance/payment-channels/:id/toggle', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const updated = store.togglePaymentChannel(
        authedReq.authUser!,
        String(req.params.id),
        authedReq.correlationId
      );
      res.json(updated);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/finance/supplier-payments', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const created = store.recordSupplierPayment(
        authedReq.authUser!,
        req.body,
        authedReq.correlationId
      );
      res.status(201).json(created);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/finance/chart-of-accounts', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const created = store.createChartAccount(
        authedReq.authUser!,
        req.body,
        authedReq.correlationId
      );
      res.status(201).json(created);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/payment-intents', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const idemKey = req.header('idempotency-key');
      const intent = store.createPaymentIntent(
        authedReq.authUser!,
        req.body,
        idemKey,
        authedReq.correlationId
      );
      res.status(201).json(intent);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/webhooks/:provider', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    if (!isDemoAuthEnabled(process.env)) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Simulated webhook ingestion is disabled outside demo mode.' } });
      return;
    }
    try {
      const user = authedReq.authUser!;
      const canSimulateWebhook =
        store.hasPermission(user.role, 'finance.prepare') ||
        store.hasPermission(user.role, 'finance.approve') ||
        store.hasPermission(user.role, 'ops.write') ||
        store.hasPermission(user.role, 'grc.write');
      if (!canSimulateWebhook) {
        store.requirePermission(user, 'finance.prepare', authedReq.correlationId, 'WEBHOOK', String(req.params.provider));
      }
      const result = store.ingestProviderWebhook(
        user.tenantId,
        String(req.params.provider),
        req.body,
        authedReq.correlationId
      );
      res.status(result.duplicate ? 200 : 201).json(result);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post(
    '/api/v1/receipts/:id/allocations',
    requireAuth as express.RequestHandler,
    (req, res) => {
      const authedReq = req as AuthedRequest;
      try {
        const receipt = store.allocateReceipt(
          authedReq.authUser!,
          String(req.params.id),
          req.body,
          authedReq.correlationId
        );
        res.json(receipt);
      } catch (err) {
        sendDomainError(res, err, authedReq.correlationId);
      }
    }
  );

  app.post('/api/v1/finance/journals', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const entry = store.postManualJournal(
        authedReq.authUser!,
        req.body,
        authedReq.correlationId
      );
      res.status(201).json(entry);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/refund-requests', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const created = store.createRefundRequest(
        authedReq.authUser!,
        req.body,
        authedReq.correlationId
      );
      res.status(201).json(created);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post(
    '/api/v1/refund-requests/:id/decision',
    requireAuth as express.RequestHandler,
    (req, res) => {
      const authedReq = req as AuthedRequest;
      try {
        const { decision, decisionNote } = req.body as {
          decision: 'APPROVED' | 'REJECTED';
          decisionNote: string;
        };
        const updated = store.decideRefundRequest(
          authedReq.authUser!,
          String(req.params.id),
          decision,
          decisionNote,
          authedReq.correlationId
        );
        res.json(updated);
      } catch (err) {
        sendDomainError(res, err, authedReq.correlationId);
      }
    }
  );

  app.post(
    '/api/v1/finance/daily-closes/:id/submit',
    requireAuth as express.RequestHandler,
    (req, res) => {
      const authedReq = req as AuthedRequest;
      try {
        const close = store.submitDailyClose(
          authedReq.authUser!,
          String(req.params.id),
          authedReq.correlationId
        );
        res.json(close);
      } catch (err) {
        sendDomainError(res, err, authedReq.correlationId);
      }
    }
  );

  app.post(
    '/api/v1/finance/daily-closes/:id/signoff',
    requireAuth as express.RequestHandler,
    (req, res) => {
      const authedReq = req as AuthedRequest;
      try {
        const { decision, acceptExceptions } = req.body as {
          decision: 'SIGN_OFF' | 'RETURN_FOR_REVIEW';
          acceptExceptions: boolean;
        };
        const close = store.signOffDailyClose(
          authedReq.authUser!,
          String(req.params.id),
          decision,
          Boolean(acceptExceptions),
          authedReq.correlationId
        );
        res.json(close);
      } catch (err) {
        sendDomainError(res, err, authedReq.correlationId);
      }
    }
  );

  app.post(
    '/api/v1/finance/daily-closes/:id/exceptions/:excId/escalate',
    requireAuth as express.RequestHandler,
    (req, res) => {
      const authedReq = req as AuthedRequest;
      try {
        const result = store.escalateCloseExceptionToIncident(
          authedReq.authUser!,
          String(req.params.id),
          String(req.params.excId),
          authedReq.correlationId
        );
        res.status(201).json(result);
      } catch (err) {
        sendDomainError(res, err, authedReq.correlationId);
      }
    }
  );

  // SmartSchool Queue (QUE-001..006)
  app.get('/api/v1/queues/tickets', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const user = authedReq.authUser!;
      store.requirePermission(user, 'queue.read', authedReq.correlationId, 'QUEUE', 'LIST');
      const servicePoints = store.state.servicePoints.filter(
        (s) => s.tenantId === user.tenantId
      );
      const tickets = store.state.queueTickets.filter((q) => q.tenantId === user.tenantId);
      // Privacy-safe public screen projection (QUE-002 / TEST-018)
      const publicDisplay = tickets
        .filter((q) => ['WAITING', 'CALLED', 'SERVING'].includes(q.state))
        .map((q) => ({
          id: q.id,
          tokenNumber: q.tokenNumber,
          servicePointName: q.servicePointName,
          state: q.state,
          calledAt: q.calledAt ?? null,
        }));
      res.json({ servicePoints, tickets, publicDisplay });
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/queues/tickets', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const ticket = store.issueQueueTicket(
        authedReq.authUser!,
        req.body,
        authedReq.correlationId
      );
      res.status(201).json(ticket);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post(
    '/api/v1/queues/tickets/:id/events',
    requireAuth as express.RequestHandler,
    (req, res) => {
      const authedReq = req as AuthedRequest;
      try {
        const { nextState, disposition } = req.body as {
          nextState:
            | 'WAITING'
            | 'CALLED'
            | 'SERVING'
            | 'COMPLETED'
            | 'TRANSFERRED'
            | 'DEFERRED'
            | 'CANCELLED';
          disposition?: string;
        };
        const ticket = store.transitionQueueTicket(
          authedReq.authUser!,
          String(req.params.id),
          nextState,
          disposition,
          authedReq.correlationId
        );
        res.json(ticket);
      } catch (err) {
        sendDomainError(res, err, authedReq.correlationId);
      }
    }
  );

  // SOC / ITSM / ITOM
  app.get('/api/v1/ops/overview', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const user = authedReq.authUser!;
      store.requirePermission(user, 'ops.read', authedReq.correlationId, 'SOC', 'OVERVIEW');
      const tId = user.tenantId;
      res.json({
        serviceCatalogue: store.state.serviceCatalogue.filter((s) => s.tenantId === tId),
        incidents: store.state.incidents.filter((i) => i.tenantId === tId),
        changes: store.state.changes.filter((c) => c.tenantId === tId),
        outboxEvents: store.state.outboxEvents.filter((o) => o.tenantId === tId).slice(0, 12),
        metrics: {
          openIncidents: store.state.incidents.filter(
            (i) => i.tenantId === tId && i.status !== 'RESOLVED'
          ).length,
          pendingChanges: store.state.changes.filter(
            (c) => c.tenantId === tId && c.status === 'PROPOSED'
          ).length,
          webhookBacklog: store.state.webhookInbox.filter(
            (w) => w.tenantId === tId && w.processStatus === 'PENDING_PROCESSING'
          ).length,
          missingRegisters: store.state.registers.filter(
            (r) => r.tenantId === tId && r.status === 'MISSING_REGISTER'
          ).length,
        },
      });
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/ops/alerts/ingest', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const inc = store.ingestSyntheticAlert(
        authedReq.authUser!,
        req.body,
        authedReq.correlationId
      );
      res.status(201).json(inc);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post(
    '/api/v1/ops/incidents/:id/transition',
    requireAuth as express.RequestHandler,
    (req, res) => {
      const authedReq = req as AuthedRequest;
      try {
        const { nextStatus, detail } = req.body as {
          nextStatus: 'OPEN' | 'INVESTIGATING' | 'MITIGATED' | 'RESOLVED';
          detail: string;
        };
        const inc = store.transitionIncident(
          authedReq.authUser!,
          String(req.params.id),
          nextStatus,
          detail,
          authedReq.correlationId
        );
        res.json(inc);
      } catch (err) {
        sendDomainError(res, err, authedReq.correlationId);
      }
    }
  );

  app.post('/api/v1/ops/changes', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const chg = store.proposeChange(
        authedReq.authUser!,
        req.body,
        authedReq.correlationId
      );
      res.status(201).json(chg);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post(
    '/api/v1/ops/changes/:id/approval',
    requireAuth as express.RequestHandler,
    (req, res) => {
      const authedReq = req as AuthedRequest;
      try {
        const { decision } = req.body as { decision: 'APPROVED' | 'REJECTED' };
        const chg = store.decideChange(
          authedReq.authUser!,
          String(req.params.id),
          decision,
          authedReq.correlationId
        );
        res.json(chg);
      } catch (err) {
        sendDomainError(res, err, authedReq.correlationId);
      }
    }
  );

  // GRC & Append-only Audit Trail
  app.get('/api/v1/grc/overview', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const user = authedReq.authUser!;
      store.requirePermission(user, 'grc.read', authedReq.correlationId, 'GRC', 'OVERVIEW');
      const tId = user.tenantId;
      res.json({
        risks: store.state.risks.filter((r) => r.tenantId === tId),
        controls: store.state.controls.filter((c) => c.tenantId === tId),
        regulatoryGates: store.state.regulatoryGates,
        auditEvents: store.state.auditEvents.filter((a) => a.tenantId === tId),
        dataPrivacyAudit: store.getDataPrivacyAudit(tId),
      });
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.get('/api/v1/grc/privacy-audit', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const user = authedReq.authUser!;
      store.requirePermission(
        user,
        'grc.read',
        authedReq.correlationId,
        'DATA_PRIVACY_AUDIT',
        'OVERVIEW'
      );
      res.json(store.getDataPrivacyAudit(user.tenantId));
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.get('/api/v1/audit-events', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const user = authedReq.authUser!;
      store.requirePermission(user, 'audit.read', authedReq.correlationId, 'AUDIT', 'LIST');
      res.json({
        items: store.state.auditEvents.filter((a) => a.tenantId === user.tenantId),
      });
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  // Governed AI Advisory (AI-001..009)
  app.get('/api/v1/ai/suggestions', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const user = authedReq.authUser!;
      store.requirePermission(user, 'ai.use', authedReq.correlationId, 'AI_SUGGESTION', 'LIST');
      res.json({
        items: store.state.aiSuggestions.filter((a) => a.tenantId === user.tenantId),
      });
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/ai/suggestions', requireAuth as express.RequestHandler, async (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const user = authedReq.authUser!;
      store.requirePermission(user, 'ai.use', authedReq.correlationId, 'AI_SUGGESTION', 'GENERATE');
      const { useCase } = req.body as {
        useCase: 'DSFC_VARIANCE_EXPLANATION' | 'SOC_INCIDENT_TRIAGE' | 'MANAGEMENT_COMMENTARY';
      };
      const tId = user.tenantId;

      // Strictly minimise & redact PII before external model call (AI-005)
      let minimisedSummary: Record<string, unknown> = {};
      let inputRefs: string[] = [];

      if (useCase === 'DSFC_VARIANCE_EXPLANATION') {
        const close = store.state.dailyCloses.find((d) => d.tenantId === tId);
        minimisedSummary = {
          closeDate: close?.closeDate ?? '2026-11-28',
          currency: 'KES',
          state: close?.state ?? 'REVIEW_REQUIRED',
          summary: close?.summary ?? {},
          exceptionCategories: (close?.exceptions ?? []).map((e) => ({
            category: e.category,
            amountKes: e.amount,
            ageHours: e.ageHours,
            status: e.status,
          })),
          piiRedacted: true,
        };
        if (close) inputRefs = [close.id];
      } else if (useCase === 'SOC_INCIDENT_TRIAGE') {
        const openIncs = store.state.incidents.filter((i) => i.tenantId === tId);
        minimisedSummary = {
          openIncidentCount: openIncs.filter((i) => i.status !== 'RESOLVED').length,
          incidents: openIncs.map((i) => ({
            incidentNo: i.incidentNo,
            serviceCode: i.serviceCode,
            severity: i.severity,
            status: i.status,
            slaRemainingMins: i.slaRemainingMins,
          })),
          piiRedacted: true,
        };
        inputRefs = openIncs.map((i) => i.incidentNo);
      } else {
        const close = store.state.dailyCloses.find((d) => d.tenantId === tId);
        const missingRegs = store.state.registers.filter(
          (r) => r.tenantId === tId && r.status === 'MISSING_REGISTER'
        ).length;
        minimisedSummary = {
          tenantSlug: store.state.tenants.find((t) => t.id === tId)?.slug,
          financeCloseState: close?.state ?? 'OPEN',
          unmatchedVarianceKes: close?.summary.unmatchedVarianceTotal ?? '0.00',
          missingRegistersCount: missingRegs,
          openIncidentsCount: store.state.incidents.filter(
            (i) => i.tenantId === tId && i.status !== 'RESOLVED'
          ).length,
          piiRedacted: true,
        };
        inputRefs = ['TENANT_OPS_AGGREGATE'];
      }

      const aiResult = await generateGovernedAdvisory({
        useCase: useCase || 'DSFC_VARIANCE_EXPLANATION',
        minimisedSummary,
      });

      const suggestion = {
        id: `ai-${crypto.randomUUID().slice(0, 8)}`,
        tenantId: tId,
        useCase: useCase || 'DSFC_VARIANCE_EXPLANATION',
        model: aiResult.model,
        promptVersion: aiResult.promptVersion,
        inputRefs,
        minimisedPayloadPreview: JSON.stringify(minimisedSummary),
        advisoryText: aiResult.advisoryText,
        uncertaintyNote: aiResult.uncertaintyNote,
        status: 'PENDING_HUMAN_REVIEW' as const,
        requestedBy: user.fullName,
        requestedAt: new Date().toISOString(),
      };
      store.state.aiSuggestions.unshift(suggestion);

      store.appendAudit({
        tenantId: tId,
        actorType: 'AI_ADVISORY',
        actorId: aiResult.model,
        actorRole: user.role,
        action: 'AI_SUGGESTION_GENERATED',
        entityType: 'AI_SUGGESTION',
        entityId: suggestion.id,
        correlationId: authedReq.correlationId,
        reasonCode: useCase,
        beforeState: {},
        afterState: { model: aiResult.model, status: 'PENDING_HUMAN_REVIEW' },
        sensitivityClass: 'PUBLIC_OPS',
        summary: `Generated advisory draft ${suggestion.id} using ${aiResult.model} (PII redacted; human review required).`,
      });

      res.status(201).json(suggestion);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post(
    '/api/v1/ai/suggestions/:id/review',
    requireAuth as express.RequestHandler,
    (req, res) => {
      const authedReq = req as AuthedRequest;
      try {
        const user = authedReq.authUser!;
        store.requirePermission(
          user,
          'ai.review',
          authedReq.correlationId,
          'AI_SUGGESTION',
          String(req.params.id)
        );
        const sug = store.state.aiSuggestions.find(
          (a) => a.id === req.params.id && a.tenantId === user.tenantId
        );
        if (!sug) throw new DomainError(404, 'NOT_FOUND', 'AI suggestion not found.');
        const { decision, reviewNote } = req.body as {
          decision: 'ACCEPTED' | 'REJECTED';
          reviewNote: string;
        };
        sug.status = decision;
        sug.reviewerId = user.id;
        sug.reviewerName = user.fullName;
        sug.reviewNote = reviewNote || `${decision} by human reviewer.`;
        sug.reviewedAt = new Date().toISOString();

        store.appendOutbox(
          user.tenantId,
          'ai.suggestion.reviewed',
          'AI_SUGGESTION',
          sug.id,
          authedReq.correlationId
        );
        store.appendAudit({
          tenantId: user.tenantId,
          actorType: 'USER',
          actorId: user.id,
          actorRole: user.role,
          action: `AI_SUGGESTION_${decision}`,
          entityType: 'AI_SUGGESTION',
          entityId: sug.id,
          correlationId: authedReq.correlationId,
          reasonCode: 'HUMAN_IN_THE_LOOP_REVIEW',
          beforeState: { status: 'PENDING_HUMAN_REVIEW' },
          afterState: { status: decision },
          sensitivityClass: 'PUBLIC_OPS',
          summary: `Human reviewer ${user.fullName} ${decision.toLowerCase()} AI suggestion ${sug.id}.`,
        });
        res.json(sug);
      } catch (err) {
        sendDomainError(res, err, authedReq.correlationId);
      }
    }
  );

  // Command Center Dashboard Summary
  app.get('/api/v1/dashboard/summary', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    const user = authedReq.authUser!;
    const tId = user.tenantId;
    const schools = store.listSchools(user);
    const activeSchool = schools[0];
    const canViewLearners = store.hasPermission(user.role, 'learner.read');
    const canViewFinance = store.hasPermission(user.role, 'finance.read');
    const canViewHr = store.hasPermission(user.role, 'hr.read');
    const canViewExams = store.hasPermission(user.role, 'exam.read');

    const learners = canViewLearners
      ? store.listLearners(user, authedReq.correlationId)
      : [];
    const activeLearnersList = learners.filter((l) => l.enrolmentStatus === 'ACTIVE');
    const classes = store.state.classes.filter((c) => c.tenantId === tId);

    const close = canViewFinance
      ? store.state.dailyCloses.find((d) => d.tenantId === tId)
      : undefined;
    const invoices = canViewFinance
      ? store.state.invoices.filter((i) => i.tenantId === tId)
      : [];
    const receipts = canViewFinance
      ? store.state.receipts.filter((r) => r.tenantId === tId)
      : [];
    const refunds = canViewFinance
      ? store.state.refundRequests.filter((r) => r.tenantId === tId)
      : [];

    const totalConfirmedCents = receipts.reduce((acc, r) => acc + toCents(r.amount), 0);
    const totalRefundsApprovedCents = refunds
      .filter((r) => r.status === 'APPROVED')
      .reduce((acc, r) => acc + toCents(r.amount), 0);
    const outstandingCents = invoices.reduce((acc, i) => acc + toCents(i.balanceAmount), 0);

    const staffCount = canViewHr
      ? store.state.staff.filter((s) => s.tenantId === tId && s.status === 'ACTIVE').length
      : null;

    res.json({
      activeSchool,
      stats: {
        activeLearners: canViewLearners ? activeLearnersList.length : null,
        verifiedGuardians: canViewLearners
          ? activeLearnersList.filter((l) =>
              l.guardians.some((g) => g.authorityStatus === 'VERIFIED')
            ).length
          : null,
        activeStaff: staffCount,
        feeCollectedTerm: canViewFinance ? fromCents(totalConfirmedCents) : null,
        classCount: classes.length,
        assessmentCount: canViewExams
          ? store.state.assessments.filter((a) => a.tenantId === tId).length
          : null,
        paymentTransactionCount: canViewFinance ? receipts.length : null,
        systemUsersCount: store.state.users.filter((u) => u.tenantId === tId && u.status === 'ACTIVE')
          .length,
        securityRolesCount: 9,
        missingRegisters: store.state.registers.filter(
          (r) => r.tenantId === tId && r.status === 'MISSING_REGISTER'
        ).length,
        openIncidents: store.state.incidents.filter(
          (i) => i.tenantId === tId && i.status !== 'RESOLVED'
        ).length,
        activeTransportRoutes: store.state.transportRoutes.filter(
          (r) => r.tenantId === tId && r.status === 'ACTIVE'
        ).length,
        dsfcState: close?.state ?? (canViewFinance ? 'OPEN' : 'RESTRICTED'),
        providerConfirmedTotal: close?.summary.providerConfirmedTotal ?? null,
        unmatchedVarianceTotal: close?.summary.unmatchedVarianceTotal ?? null,
        outstandingInvoiceCount: canViewFinance
          ? invoices.filter((i) => i.status !== 'PAID').length
          : null,
      },
      genderBreakdown: canViewLearners
        ? {
            male: activeLearnersList.filter((l) => l.gender === 'MALE').length,
            female: activeLearnersList.filter((l) => l.gender === 'FEMALE').length,
          }
        : null,
      classEnrollment: canViewLearners
        ? classes
            .map((cls) => ({
              classId: cls.id,
              className: cls.name,
              count: activeLearnersList.filter((l) => l.classId === cls.id).length,
            }))
            .sort((a, b) => b.count - a.count)
        : null,
      financeOverview: canViewFinance
        ? {
            totalConfirmed: fromCents(totalConfirmedCents),
            totalRefundsApproved: fromCents(totalRefundsApprovedCents),
            unmatchedVariance: close?.summary.unmatchedVarianceTotal ?? '0.00',
            transactionCount: receipts.length,
            outstandingBalance: fromCents(outstandingCents),
          }
        : null,
      recentPayments: canViewFinance
        ? receipts.slice(0, 5).map((r) => ({
            id: r.id,
            receiptNo: r.receiptNo,
            payerHint: r.payerHint,
            providerCode: r.providerCode,
            amount: r.amount,
            allocationStatus: r.allocationStatus,
            receivedAt: r.receivedAt,
          }))
        : null,
      pendingApprovals: {
        refundRequests: store.state.refundRequests.filter(
          (r) => r.tenantId === tId && r.status === 'PENDING_APPROVAL'
        ).length,
        socChanges: store.state.changes.filter(
          (c) => c.tenantId === tId && c.status === 'PROPOSED'
        ).length,
        leaveRequests: store.state.leaveRequests.filter(
          (l) => l.tenantId === tId && l.status === 'PENDING'
        ).length,
        aiSuggestions: store.state.aiSuggestions.filter(
          (a) => a.tenantId === tId && a.status === 'PENDING_HUMAN_REVIEW'
        ).length,
        procurementRequisitions: store.state.purchaseRequisitions.filter(
          (p) => p.tenantId === tId && p.status === 'PENDING_APPROVAL'
        ).length,
      },
    });
  });

  // Parent / Guardian Scoped Portal
  app.get('/api/v1/parent/portal', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      res.json(store.getParentPortalOverview(authedReq.authUser!, authedReq.correlationId));
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  // Procurement, Stores & Inventory Control
  app.get('/api/v1/procurement/overview', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      res.json(store.getProcurementOverview(authedReq.authUser!, authedReq.correlationId));
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/procurement/requisitions', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const created = store.createPurchaseRequisition(
        authedReq.authUser!,
        req.body,
        authedReq.correlationId
      );
      res.status(201).json(created);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post(
    '/api/v1/procurement/requisitions/:id/decision',
    requireAuth as express.RequestHandler,
    (req, res) => {
      const authedReq = req as AuthedRequest;
      try {
        const { decision, decisionNote } = req.body as {
          decision: 'APPROVED' | 'REJECTED';
          decisionNote: string;
        };
        const updated = store.decidePurchaseRequisition(
          authedReq.authUser!,
          String(req.params.id),
          decision,
          decisionNote || '',
          authedReq.correlationId
        );
        res.json(updated);
      } catch (err) {
        sendDomainError(res, err, authedReq.correlationId);
      }
    }
  );

  app.post(
    '/api/v1/procurement/inventory/:id/adjust',
    requireAuth as express.RequestHandler,
    (req, res) => {
      const authedReq = req as AuthedRequest;
      try {
        const updated = store.adjustInventoryStock(
          authedReq.authUser!,
          String(req.params.id),
          req.body,
          authedReq.correlationId
        );
        res.json(updated);
      } catch (err) {
        sendDomainError(res, err, authedReq.correlationId);
      }
    }
  );

  app.post(
    '/api/v1/procurement/fixed-assets',
    requireAuth as express.RequestHandler,
    (req, res) => {
      const authedReq = req as AuthedRequest;
      try {
        const created = store.createFixedAsset(
          authedReq.authUser!,
          req.body,
          authedReq.correlationId
        );
        res.status(201).json(created);
      } catch (err) {
        sendDomainError(res, err, authedReq.correlationId);
      }
    }
  );

  // Identity, Access Control & Guardian Verification
  app.get('/api/v1/access/overview', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      res.json(store.getAccessOverview(authedReq.authUser!, authedReq.correlationId));
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post(
    '/api/v1/access/guardians/:learnerId/:guardianId/verify',
    requireAuth as express.RequestHandler,
    (req, res) => {
      const authedReq = req as AuthedRequest;
      try {
        const updated = store.verifyGuardianAuthority(
          authedReq.authUser!,
          String(req.params.learnerId),
          String(req.params.guardianId),
          req.body,
          authedReq.correlationId
        );
        res.json(updated);
      } catch (err) {
        sendDomainError(res, err, authedReq.correlationId);
      }
    }
  );

  // System & Tenant Configuration Settings
  app.get('/api/v1/settings', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      store.requirePermission(
        authedReq.authUser!,
        'school.read',
        authedReq.correlationId,
        'TENANT_SETTINGS',
        'READ'
      );
      res.json(store.getSettings(authedReq.authUser!));
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.put('/api/v1/settings', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const updated = store.updateSettings(
        authedReq.authUser!,
        req.body,
        authedReq.correlationId
      );
      res.json(updated);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  // Unified Reports Hub (Role-Gated)
  app.get('/api/v1/reports/overview', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      res.json(store.getReportsOverview(authedReq.authUser!, authedReq.correlationId));
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  // Examination & Assessments (ACA-005)
  app.get('/api/v1/exams/overview', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const user = authedReq.authUser!;
      store.requirePermission(user, 'exam.read', authedReq.correlationId, 'EXAM', 'OVERVIEW');
      const tId = user.tenantId;
      res.json({
        assessments: store.state.assessments.filter((a) => a.tenantId === tId),
        results: store.state.assessmentResults.filter((r) => r.tenantId === tId),
        learners: store.listLearners(user, authedReq.correlationId),
        classes: store.state.classes.filter((c) => c.tenantId === tId),
        academicTransitions: store.state.academicTransitions.filter((b) => b.tenantId === tId),
      });
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/exams/results', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const result = store.recordAssessmentMark(
        authedReq.authUser!,
        req.body,
        authedReq.correlationId
      );
      res.status(201).json(result);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/exams/results/batch', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const { assessmentId, entries } = req.body as {
        assessmentId: string;
        entries: Array<{ learnerId: string; score: number }>;
      };
      const items = store.recordAssessmentBatch(
        authedReq.authUser!,
        assessmentId,
        entries,
        authedReq.correlationId
      );
      res.status(201).json({ items });
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/exams/transitions/:id/approve', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const batch = store.approveAcademicTransition(
        authedReq.authUser!,
        String(req.params.id),
        authedReq.correlationId
      );
      res.json(batch);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  // HR & Leave (HR-001, HR-002)
  app.get('/api/v1/hr/overview', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const user = authedReq.authUser!;
      store.requirePermission(user, 'hr.read', authedReq.correlationId, 'HR', 'OVERVIEW');
      const tId = user.tenantId;
      res.json({
        staff: store.state.staff.filter((s) => s.tenantId === tId),
        leaveRequests: store.state.leaveRequests.filter((l) => l.tenantId === tId),
      });
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/hr/leave-requests', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const created = store.createLeaveRequest(
        authedReq.authUser!,
        req.body,
        authedReq.correlationId
      );
      res.status(201).json(created);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post(
    '/api/v1/hr/leave-requests/:id/decision',
    requireAuth as express.RequestHandler,
    (req, res) => {
      const authedReq = req as AuthedRequest;
      try {
        const { decision } = req.body as { decision: 'APPROVED' | 'REJECTED' };
        const updated = store.decideLeaveRequest(
          authedReq.authUser!,
          String(req.params.id),
          decision,
          authedReq.correlationId
        );
        res.json(updated);
      } catch (err) {
        sendDomainError(res, err, authedReq.correlationId);
      }
    }
  );

  // Transport (TRN-001..005)
  app.get('/api/v1/transport/overview', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const user = authedReq.authUser!;
      store.requirePermission(user, 'transport.read', authedReq.correlationId, 'TRANSPORT', 'OVERVIEW');
      const tId = user.tenantId;
      res.json({
        routes: store.state.transportRoutes.filter((r) => r.tenantId === tId),
        tripEvents: store.state.tripEvents.filter((e) => e.tenantId === tId),
      });
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/transport/trip-events', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const created = store.recordTripEvent(
        authedReq.authUser!,
        req.body,
        authedReq.correlationId
      );
      res.status(201).json(created);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  // Guardian Communications (COM-001..005)
  app.get('/api/v1/comms/overview', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const user = authedReq.authUser!;
      store.requirePermission(user, 'comms.read', authedReq.correlationId, 'COMMS', 'OVERVIEW');
      const tId = user.tenantId;
      res.json({
        templates: store.state.messageTemplates.filter((m) => m.tenantId === tId),
        deliveries: store.state.messageDeliveries.filter((d) => d.tenantId === tId),
        learners: store.listLearners(user, authedReq.correlationId),
      });
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  app.post('/api/v1/comms/dispatch', requireAuth as express.RequestHandler, (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const delivery = store.dispatchGuardianMessage(
        authedReq.authUser!,
        req.body,
        authedReq.correlationId
      );
      res.status(201).json(delivery);
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  // School Co-Driver (Direct Tenant-Scoped Query Mode OR Governed Gemini AI Mode)
  app.post('/api/v1/codriver/query', requireAuth as express.RequestHandler, async (req, res) => {
    const authedReq = req as AuthedRequest;
    try {
      const user = authedReq.authUser!;
      const { prompt, aiEnabled } = req.body as {
        prompt: string;
        aiEnabled?: boolean;
      };
      if (!prompt || !prompt.trim()) {
        throw new DomainError(400, 'VALIDATION_FAILED', 'Query prompt is required.');
      }

      if (!aiEnabled) {
        const direct = store.queryCoDriverDirect(user, prompt, authedReq.correlationId);
        res.json({
          ...direct,
          correlationId: authedReq.correlationId,
          aiMode: false,
        });
        return;
      }

      // Governed AI Mode: check ai.use permission, minimise PII, call Gemini 4 Hydrogen
      store.requirePermission(user, 'ai.use', authedReq.correlationId, 'CODRIVER_AI', 'QUERY');
      const directContext = store.queryCoDriverDirect(user, prompt, authedReq.correlationId);
      const aiRes = await generateGovernedAdvisory({
        useCase: 'MANAGEMENT_COMMENTARY',
        minimisedSummary: {
          question: prompt.trim(),
          verifiedTenantFacts: directContext.answer,
          sources: directContext.sources,
          piiRedacted: true,
        },
      });
      res.json({
        mode: 'GOVERNED_GEMINI_AI',
        title: `Governed AI Advisory · ${directContext.title}`,
        answer: aiRes.advisoryText,
        uncertaintyNote: aiRes.uncertaintyNote,
        model: aiRes.model,
        sources: directContext.sources,
        correlationId: authedReq.correlationId,
        aiMode: true,
      });
    } catch (err) {
      sendDomainError(res, err, authedReq.correlationId);
    }
  });

  // Vite dev middleware or production static assets
  if (!isProduction) {
    // HMR is disabled in AI Studio Cloud Run iframe; serve WebSocket-free /@vite/client runtime helpers
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.send(`
const sheetsMap = new Map();
export class ErrorOverlay {}
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    const publicDir = path.resolve(__dirname, 'public');
    if (fs.existsSync(publicDir)) {
      app.use(express.static(publicDir));
    }
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SchoolOS Kenya server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SchoolOS Kenya server:', err);
  process.exit(1);
});
