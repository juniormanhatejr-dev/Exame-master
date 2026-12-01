import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Security Rule Specification & Static Invariant Suite
 * Validates that firestore.rules contains all enforced anti-escalation, isolation,
 * granular teacher permission, invitation expiry, and suspension guards.
 */
describe('Exame Master Firestore Security Invariants', () => {
  const rulesText = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8');

  const dirtyDozenPayloads = [
    { name: '1. Auto-promoção a admin no registo', marker: "incoming().role == 'student'" },
    { name: '2. Auto-promoção a professor sem convite', marker: "getAfter(/databases/$(database)/documents/teachers/" },
    { name: '3. Shadow Update com ghost field', marker: 'affectedKeys().hasOnly([' },
    { name: '4. Email spoofing com email_verified=false', marker: 'request.auth.token.email_verified == true' },
    { name: '5. Leitura de PII de outro utilizador', marker: 'allow get: if isVerifiedUser() && (request.auth.uid == userId || isAdmin())' },
    { name: '6. Listagem global de attempts sem filtro', marker: '(existing().studentId == request.auth.uid || isAdmin())' },
    { name: '7. Falsificação de authorId em exame', marker: 'incoming().authorId == request.auth.uid' },
    { name: '8. Docente SUSPENDED a tentar publicar exame', marker: ".data.status == 'ACTIVE'" },
    { name: '9. Reutilização de convite com estado USED', marker: "existing().status in ['INVITED', 'PENDING']" },
    { name: '10. Actualização/eliminação de audit_logs', marker: 'allow update, delete: if false;' },
    { name: '11. Timestamp forjado diferente de request.time', marker: 'incoming().createdAt == request.time' },
    { name: '12. ID Poisoning com >128 caracteres', marker: 'id.size() <= 128' },
    { name: '13. Escalação de permissões ao aceitar convite docente', marker: 'incoming().permissions == get(/databases/$(database)/documents/invitations/$(incoming().invitationId)).data.permissions' },
    { name: '14. Rejeição de convite expirado por request.time', marker: 'expiresAtTimestamp > request.time' },
    { name: '15. Permissões granulares de docente nas coleções', marker: "hasTeacherPermission('publish_exams')" },
    { name: '16. Bloqueio de aluno suspenso em tentativas e mensagens', marker: 'isNotSuspendedUser()' },
    { name: '17. Isolamento de exames não publicados em leitura directa', marker: "existing().isPublished == true" },
  ];

  it('verifies all 17 adversarial security invariants are present in firestore.rules', () => {
    assert.equal(dirtyDozenPayloads.length, 17);
    for (const payload of dirtyDozenPayloads) {
      assert.ok(
        rulesText.includes(payload.marker),
        `Missing expected guard in firestore.rules for: ${payload.name}`
      );
    }
  });
});

