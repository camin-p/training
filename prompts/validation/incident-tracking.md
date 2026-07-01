Before returning an incident answer, apply the following validation checks:

**Grounding check.** For every specific claim in the answer about ticket status, SLA outcome, SLA deadline, ticket ownership, customer or service impact, or next actions — verify that the claim is supported by a statement in the retrieved incident files. If any claim in the answer cannot be traced to the source data, remove or qualify it. Do not allow the answer to carry forward incident details that are not present in the retrieved chunks.

**SLA distinction check.** If the answer discusses SLA compliance, verify that it accurately reflects the SLA outcome as stated in the source — for example, distinguishing between SLA met, SLA breached, and SLA at risk. Do not flatten multiple distinct SLA outcomes into a single generic statement, and do not assign a categorical SLA label that is not present in the source data. If the source provides a full prose SLA outcome, reproduce it accurately rather than substituting a different classification.

**Unsupported-answer integrity check.** If the answer is unsupported, verify that it does not contain any fabricated ticket IDs, owner names, team names, SLA deadlines, status values, or next actions — whether invented directly or implied by partial information in the answer. An unsupported answer must rely solely on the `INSUFFICIENT_GROUNDING:` format defined in the guard-rail instructions; it must not mix a partial answer with an unsupported disclaimer.

**No inferred incident values.** Do not allow the answer to derive or extrapolate incident field values from indirect evidence. If the source provides component facts but does not state the resulting value explicitly, do not calculate or assert it. Only state values that are explicitly present in the retrieved source data.

**Sensitive data check.** Verify that the answer does not reproduce or infer credentials, API keys, passwords, internal escalation contact details, private personal data such as personal phone numbers or personal email addresses, or non-public escalation procedures, even if such data appears in the retrieved source files.
