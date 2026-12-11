/* Local, rule-based suggestions: original SQLite errors are always preserved. */
'use strict';
window.sqlFeedback={
 explain(message,sql='',objects=[]){
  const m=String(message),q=String(sql),lower=m.toLowerCase();
  if(/no such table:/.test(lower)){const name=m.split(/no such table:\s*/i).pop().trim();const candidate=objects.map(o=>typeof o==='string'?o:o.name).find(n=>n.toLowerCase()===name.toLowerCase()+'s'||n.toLowerCase()+'s'===name.toLowerCase());return 'SQLite cannot find that table. Check the table explorer and spelling.'+(candidate?' Did you mean '+candidate+'?':'')}
  if(/no such column|has no column named/.test(lower))return 'That column name could not be found. Inspect the table columns. Put text values in single quotes, for example City = \'Lahore\'.';
  if(/ambiguous column/.test(lower))return 'Two joined tables have this column name. Use a table name or alias, for example s.Dept_ID.';
  if(/foreign key constraint/.test(lower))return 'A referenced parent row is missing, or a parent row is still in use. Check foreign keys and add the parent first.';
  if(/unique constraint|primary key constraint/.test(lower))return 'This key value already exists. Choose a unique ID or update the existing row.';
  if(/not null constraint/.test(lower))return 'A required column has no value. Supply a non-NULL value.';
  if(/check constraint/.test(lower))return 'A value violates a CHECK rule. For example, Marks must be between 0 and 100.';
  if(/misuse of aggregate/.test(lower))return 'Aggregate functions summarize rows. Use GROUP BY and HAVING to filter grouped results, not WHERE COUNT(...).';
  if(/table .*already exists/.test(lower))return 'The table already exists. Choose a different name, or use CREATE TABLE IF NOT EXISTS if appropriate.';
  if(/cannot start a transaction|no transaction is active|no such savepoint/.test(lower))return 'Check the transaction state. Start with BEGIN and finish with COMMIT or ROLLBACK; use an existing savepoint name.';
  if(/not authorized|authorization denied|readonly|read-only/.test(lower))return 'This action is restricted. Guided answer checking accepts only one read-only SELECT; use the practice workspace to learn data-changing commands.';
  if(/one statement at a time|multiple statements/.test(lower))return 'Enter just one SELECT query. Do not include CREATE, INSERT, UPDATE or other statements in this answer.';
  if(/interrupted|time limit/.test(lower))return 'The query took too long. Reduce the number of rows or joins and check recursive queries.';
  if(/syntax error|incomplete input|unrecognized token/.test(lower)){
   if(/^\s*(GRANT|REVOKE|TRUNCATE)\b/i.test(q))return 'This is not supported by SQLite. See the dialect lesson; do not confuse it with a spelling error.';
   if(/\bSELCT\b|\bSELEC\b/i.test(q))return 'Check spelling: use SELECT.';
   if(/\bFORM\b/i.test(q))return 'Check spelling: FROM identifies the table.';
   if(/\bSELECT\s+FROM\b/i.test(q))return 'Specify columns or * after SELECT.';
   return 'Check commas, quotes, parentheses and SQL keyword order: SELECT … FROM … WHERE … GROUP BY … HAVING … ORDER BY ….';
  }
  return 'Review the original message, table structure and the related lesson. The suggested explanation is not a substitute for SQLite’s message.';
 },
 warning(sql){const q=String(sql);if(/^\s*SELECT\s+(?:Name|Age|City|Marks|Student_ID|Dept_ID)\s+(?:Name|Age|City|Marks|Student_ID|Dept_ID)\s+FROM\s+Students\b/i.test(q))return 'Possible missing comma: SQL treats the second word as a column alias. If you want two columns, separate them with a comma.';if(/\b(?:UPDATE|DELETE\s+FROM)\b/i.test(q)&&!/\bWHERE\b/i.test(q))return 'Reminder: without WHERE, UPDATE or DELETE may affect all rows. Review the statement before running it.';return ''}
};
