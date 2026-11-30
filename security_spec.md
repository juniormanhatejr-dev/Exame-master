# Especificação de Segurança Firestore — Exame Master (Phase 0 TDD)

## 1. Invariantes de Dados
1. **Registo Público Exclusivo de Estudantes**: Um utilizador comum só pode criar `/users/{uid}` com `role == 'student'` e `uid == request.auth.uid`. É proibido auto-atribuir `role: 'teacher'` ou `role: 'admin'`.
2. **Activação Docente por Convite Atómico**: Um utilizador só pode obter `/teachers/{uid}` com `status == 'ACTIVE'` se existir um convite em `/invitations/{invitationId}` com `status in ['INVITED', 'PENDING']`, `email == request.auth.token.email` e `request.auth.token.email_verified == true`, sendo a transição para `USED` atómica no mesmo lote (`existsAfter` / `getAfter`).
3. **Imutabilidade de Identidade e Papéis**: `uid`, `authorId`, `studentId`, `teacherId`, `actorUid`, `createdAt` são imutáveis após criação. Alteração de `role` em `/users/{uid}` pelo próprio utilizador é proibida.
4. **Isolamento de PII e Desempenho Privado**: `/users/{uid}`, `/attempts/{attemptId}`, `/evaluations/{evalId}` e `/academic_messages/{messageId}` não permitem leitura global; apenas o titular/participante ou administrador autenticado pode ler.
5. **Bloqueio Imediato de Docentes Suspensos/Revogados**: `isActiveTeacher()` exige existência do documento `/teachers/{request.auth.uid}` com `status == 'ACTIVE'`. Qualquer suspensão ou revogação pelo administrador revoga imediatamente permissões de escrita em `exams`, `manuals`, `videoLessons` e `evaluations`.
6. **Integridade Temporal**: Todos os campos `createdAt` e `updatedAt` são validados estritamente contra `request.time`.

## 2. "Dirty Dozen" Payloads (Casos de Teste Adversariais -> Esperado: PERMISSION_DENIED)
1. **Auto-promoção a Admin no Registo**: `POST /users/{uid}` com `{ "uid": "{uid}", "role": "admin", ... }`.
2. **Auto-promoção a Professor sem Convite**: `POST /users/{uid}` com `{ "uid": "{uid}", "role": "teacher", ... }` sem `/teachers/{uid}` válido.
3. **Ghost Field / Shadow Update**: `PATCH /users/{uid}` com `{ "isAdmin": true, "name": "Hacker", "updatedAt": request.time }`.
4. **Email Spoofing sem Verificação**: Tentativa de leitura/aceitação de convite onde `request.auth.token.email_verified == false`.
5. **Leitura de PII de Outro Estudante**: `GET /users/{otherUid}` por estudante não-administrador.
6. **Scraping de Tentativas de Exames**: `LIST /attempts` sem filtro `where('studentId', '==', auth.uid)`.
7. **Falsificação de Autor em Exame**: `POST /exams/{examId}` com `authorId != request.auth.uid`.
8. **Docente Suspenso a Publicar Conteúdo**: `POST /exams/{examId}` quando `/teachers/{uid}.status == 'SUSPENDED'`.
9. **Reutilização de Convite já Usado (Terminal State)**: `PATCH /invitations/{id}` quando `existing().status == 'USED'`.
10. **Adulteração de Log de Auditoria**: `PATCH /audit_logs/{logId}` ou `DELETE /audit_logs/{logId}`.
11. **Injecção de Timestamp Falso**: `POST /attempts/{id}` com `createdAt` diferente de `request.time`.
12. **Poisoning de ID / String Gigante**: `POST /exams/id_com_mais_de_128_chars...` ou `title` com > 200 caracteres.
