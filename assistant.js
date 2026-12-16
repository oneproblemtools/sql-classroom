/* SQL Classroom Assistant — deterministic, local-only DBMS reference. */
(function (root) {
  'use strict';
  const topics = [
    ['database','Database',['database','databases','data repository'],'A database is an organized collection of data. It lets you store, find and update information reliably. A college database may contain students, courses and enrollments.'],
    ['dbms','DBMS',['dbms','database management system'],'A database management system is software that manages stored data. It controls reading, writing, integrity and access. SQLite, PostgreSQL and MySQL are examples.'],
    ['rdbms','Relational DBMS',['rdbms','relational database','relational database management system'],'A relational DBMS stores data in related tables. Rows represent records, columns represent attributes, and keys connect related records.'],
    ['sql','SQL',['sql','structured query language'],'SQL is a language for defining, reading and changing relational databases. SQL Classroom uses SQLite. Other database engines may have different syntax.','SELECT * FROM Students;'],
    ['sqlite','SQLite',['sqlite','sqlite database'],'SQLite is an embedded relational database engine. It stores data in a local database file and does not require a separate database server.'],
    ['table','Table',['table','tables','relation'],'A table organizes data in rows and columns. Each row describes one record; each column describes one attribute.'],
    ['row','Row',['row','rows','record','records','tuple'],'A row is one record in a table. For example, a Students table may have one row for each student.'],
    ['column','Column',['column','columns','attribute','attributes','field','fields'],'A column represents one property of a record, such as Name or Marks. Its type and constraints describe the expected values.'],
    ['schema','Schema',['schema','database schema','table schema'],'A schema describes the database structure: tables, columns, data types, constraints and relationships. In SQLite you can inspect a table with PRAGMA table_info.','PRAGMA table_info(Students);'],
    ['pk','Primary key',['primary key','primary keys','pk'],'A primary key identifies each row uniquely. In relational design it must be unique and not NULL. In SQLite, INTEGER PRIMARY KEY is a common identifier; some older ordinary SQLite table definitions allow NULL in non-integer primary keys, so declare NOT NULL explicitly when appropriate.','CREATE TABLE ExampleStudent (ID INTEGER PRIMARY KEY, Name TEXT NOT NULL);'],
    ['fk','Foreign key',['foreign key','foreign keys','fk'],'A foreign key refers to a key in another table (or the same table). It helps maintain referential integrity. SQLite must have foreign-key enforcement enabled for each connection.','CREATE TABLE ExampleEnrollment (ID INTEGER PRIMARY KEY, StudentID INTEGER REFERENCES ExampleStudent(ID));'],
    ['candidate','Candidate key',['candidate key','candidate keys'],'A candidate key is a minimal set of columns that uniquely identifies a row. A table may have several candidate keys; one is selected as its primary key.'],
    ['alternate','Alternate key',['alternate key','alternate keys'],'An alternate key is a candidate key that was not chosen as the primary key. It can usually be enforced with UNIQUE and NOT NULL constraints.'],
    ['super','Superkey',['superkey','super key','super keys'],'A superkey is any set of columns that uniquely identifies a row. Unlike a candidate key, it may include unnecessary columns.'],
    ['composite','Composite key',['composite key','compound key','composite primary key'],'A composite key contains two or more columns. Together they identify a row uniquely.','CREATE TABLE ExampleRegistration (StudentID INTEGER, CourseID INTEGER, PRIMARY KEY (StudentID, CourseID));'],
    ['integrity','Referential integrity',['referential integrity','data integrity'],'Referential integrity keeps relationships valid: a non-NULL foreign-key value must match its referenced key when enforcement is enabled. Data integrity more broadly means data remains accurate and consistent.'],
    ['constraints','Constraints',['constraint','constraints','data constraints'],'Constraints are rules that the database enforces, such as PRIMARY KEY, FOREIGN KEY, UNIQUE, NOT NULL and CHECK. They protect the validity of data.','CREATE TABLE ExampleScore (ID INTEGER PRIMARY KEY, Marks INTEGER CHECK (Marks BETWEEN 0 AND 100));'],
    ['unique','UNIQUE',['unique','unique constraint','unique key'],'UNIQUE prevents duplicate non-NULL values in the constrained column or column combination. In SQLite, multiple NULL values are allowed in a UNIQUE constraint.','CREATE TABLE ExampleEmail (Email TEXT UNIQUE NOT NULL);'],
    ['notnull','NOT NULL',['not null','not null constraint'],'NOT NULL requires a value other than NULL. It does not prohibit an empty string or the number zero.','CREATE TABLE ExamplePerson (Name TEXT NOT NULL);'],
    ['check','CHECK',['check constraint','check constraints','check'],'CHECK rejects rows for which its expression evaluates to false. In SQLite a NULL result passes, so use NOT NULL too if a value is required.','CREATE TABLE ExampleMarks (Marks INTEGER NOT NULL CHECK (Marks BETWEEN 0 AND 100));'],
    ['default','DEFAULT',['default constraint','default value','default'],'DEFAULT supplies a value when an INSERT omits the column. It does not automatically replace an explicitly supplied NULL.','CREATE TABLE ExampleTask (Done INTEGER DEFAULT 0);'],
    ['null','NULL',['null','null value','null values','is null'],'NULL represents a missing or unknown value. Test it with IS NULL or IS NOT NULL, not = NULL.','SELECT * FROM Students WHERE City IS NULL;'],
    ['types','Data types',['data type','data types','sqlite types','type affinity'],'SQLite uses storage classes NULL, INTEGER, REAL, TEXT and BLOB. Column declarations normally set type affinity rather than enforcing a rigid type. STRICT tables provide stronger type enforcement.'],
    ['ddl','DDL',['ddl','data definition language'],'Data Definition Language defines or changes database structure. CREATE, ALTER and DROP are common examples. Review commands carefully before changing a database.','CREATE TABLE ExampleItem (ID INTEGER PRIMARY KEY, Name TEXT);'],
    ['dml','DML',['dml','data manipulation language'],'Data Manipulation Language changes stored records through INSERT, UPDATE and DELETE. Some classifications also include SELECT; others call SELECT DQL.'],
    ['dql','DQL',['dql','data query language'],'Data Query Language retrieves records. SELECT is the usual example.','SELECT Name, Marks FROM Students;'],
    ['dcl','DCL',['dcl','data control language','grant','revoke'],'Data Control Language manages permissions, for example GRANT and REVOKE in database servers. SQLite does not implement SQL GRANT or REVOKE; access is controlled outside the database engine.'],
    ['tcl','TCL',['tcl','transaction control language'],'Transaction Control Language manages transactions with BEGIN, COMMIT, ROLLBACK and SAVEPOINT. It lets you group changes into a unit of work.'],
    ['select','SELECT',['select','select statement','retrieve data','read records','display records','select all'],'SELECT retrieves data without changing the table. Use * for every column or list specific columns.','SELECT Name, Marks FROM Students;'],
    ['where','WHERE',['where','where clause','filter rows','filter records'],'WHERE filters individual rows before grouping. Only rows satisfying the condition appear.','SELECT Name, Marks FROM Students WHERE Marks >= 70;'],
    ['distinct','DISTINCT',['distinct','select distinct','remove duplicate results'],'DISTINCT removes duplicate result rows based on the complete selected column combination. It does not delete stored records.','SELECT DISTINCT City FROM Students;'],
    ['orderby','ORDER BY',['order by','sort results','sort rows','sort records','ascending','descending'],'ORDER BY sorts query results. ASC is ascending and DESC is descending. Without ORDER BY, the row order is not guaranteed.','SELECT Name, Marks FROM Students ORDER BY Marks DESC, Name ASC;'],
    ['limit','LIMIT',['limit','limit rows','top rows','offset'],'LIMIT restricts the number of returned rows in SQLite. OFFSET skips rows. Use ORDER BY to make the choice predictable.','SELECT Name, Marks FROM Students ORDER BY Marks DESC LIMIT 3;'],
    ['like','LIKE',['like','like operator','pattern matching','wildcard','wildcards'],'LIKE matches a text pattern. % matches zero or more characters; _ matches one character. SQLite LIKE is normally case-insensitive for ASCII letters by default.','SELECT Name FROM Students WHERE Name LIKE \'A%\';'],
    ['between','BETWEEN',['between','between operator'],'BETWEEN tests an inclusive range: x BETWEEN a AND b is equivalent to x >= a AND x <= b.','SELECT Name, Marks FROM Students WHERE Marks BETWEEN 60 AND 80;'],
    ['in','IN',['in operator','sql in','in clause','in list'],'IN checks whether a value matches any member of a list or subquery. Watch for NULL when using NOT IN.','SELECT Name, Marks FROM Students WHERE Marks IN (70, 80, 90);'],
    ['groupby','GROUP BY',['group by','grouping','group rows'],'GROUP BY forms groups of rows with the same grouping values. Aggregate functions summarize each group. Select grouped columns and aggregates for portable, predictable SQL.','SELECT City, COUNT(*) AS Total FROM Students GROUP BY City;'],
    ['having','HAVING',['having','having clause','filter groups'],'HAVING filters groups after aggregation. WHERE filters rows before grouping.','SELECT City, COUNT(*) AS Total FROM Students GROUP BY City HAVING COUNT(*) >= 2;'],
    ['aggregate','Aggregate functions',['aggregate','aggregates','aggregate function','aggregate functions','aggregation'],'An aggregate function summarizes multiple rows. COUNT counts, SUM adds, AVG averages, MIN finds the smallest value and MAX finds the largest.','SELECT COUNT(*) AS Total, AVG(Marks) AS Average FROM Students;'],
    ['count','COUNT',['count','count function','count rows','count records'],'COUNT(*) counts all rows. COUNT(column) counts only rows where that column is not NULL.','SELECT COUNT(*) AS Total FROM Students;'],
    ['sum','SUM',['sum','sum function','total marks'],'SUM adds non-NULL numeric values. It returns NULL when no non-NULL inputs exist.','SELECT SUM(Marks) AS TotalMarks FROM Students;'],
    ['avg','AVG',['avg','average','avg function','average marks'],'AVG calculates the mean of non-NULL inputs. SQLite returns a floating-point result when there is at least one non-NULL input.','SELECT AVG(Marks) AS AverageMarks FROM Students;'],
    ['minmax','MIN and MAX',['min','max','min max','minimum','maximum','min function','max function'],'MIN returns the smallest and MAX the largest non-NULL input. Both return NULL when there are no non-NULL inputs.','SELECT MIN(Marks) AS Lowest, MAX(Marks) AS Highest FROM Students;'],
    ['join','JOIN',['join','joins','sql join','combine tables'],'JOIN combines related rows from tables using a join condition. INNER JOIN keeps matches; LEFT JOIN keeps all left rows; RIGHT and FULL JOIN preserve unmatched rows on the indicated side(s).','SELECT s.Name, d.Dept_Name FROM Students s JOIN Departments d ON s.Dept_ID = d.Dept_ID;'],
    ['inner','INNER JOIN',['inner join'],'INNER JOIN returns only rows that match the join condition on both sides.','SELECT s.Name, d.Dept_Name FROM Students s INNER JOIN Departments d ON s.Dept_ID = d.Dept_ID;'],
    ['left','LEFT JOIN',['left join','left outer join'],'LEFT JOIN keeps every row from the left table. If no right row matches, the right columns contain NULL.','SELECT s.Name, d.Dept_Name FROM Students s LEFT JOIN Departments d ON s.Dept_ID = d.Dept_ID;'],
    ['right','RIGHT JOIN',['right join','right outer join'],'RIGHT JOIN keeps every row from the right table. If no left row matches, the left columns contain NULL. SQLite supports it starting with version 3.39.','SELECT s.Name, d.Dept_Name FROM Students s RIGHT JOIN Departments d ON s.Dept_ID = d.Dept_ID;'],
    ['full','FULL OUTER JOIN',['full join','full outer join'],'FULL OUTER JOIN keeps matching rows and unmatched rows from both tables, filling missing columns with NULL. SQLite supports it starting with version 3.39.','SELECT s.Name, d.Dept_Name FROM Students s FULL OUTER JOIN Departments d ON s.Dept_ID = d.Dept_ID;'],
    ['outer','Outer joins',['outer join','outer joins'],'Outer joins keep unmatched rows from one or both sides. LEFT keeps all left rows, RIGHT keeps all right rows, and FULL keeps unmatched rows from both sides. Missing columns appear as NULL.'],
    ['cross','CROSS JOIN',['cross join','cartesian product'],'CROSS JOIN returns every combination of left and right rows. With 3 left rows and 4 right rows, the output contains 12 pairs.','SELECT s.Name, d.Dept_Name FROM Students s CROSS JOIN Departments d;'],
    ['self','Self join',['self join'],'A self join uses the same table twice with different aliases. It can compare records within one table.','SELECT a.Name, b.Name FROM Students a JOIN Students b ON a.City = b.City AND a.Name < b.Name;'],
    ['natural','NATURAL JOIN',['natural join'],'NATURAL JOIN uses all column names shared by both tables as join keys. Prefer an explicit ON condition when you want the relationship to remain clear as the schema changes.'],
    ['equi','Equi join',['equi join','non equi join','non-equi join'],'An equi join uses equality in its matching condition. A non-equi join uses another comparison such as <, > or BETWEEN. Both can be expressed with JOIN ... ON.'],
    ['subquery','Subquery',['subquery','subqueries','nested query','nested queries'],'A subquery is a query inside another query. Its result can be used in the outer query.','SELECT Name, Marks FROM Students WHERE Marks > (SELECT AVG(Marks) FROM Students);'],
    ['correlated','Correlated subquery',['correlated subquery','correlated subqueries'],'A correlated subquery references a value from the outer query. Its result can depend on the current outer row.','SELECT s.Name FROM Students s WHERE s.Marks > (SELECT AVG(b.Marks) FROM Students b WHERE b.City = s.City);'],
    ['exists','EXISTS',['exists','exists operator','not exists'],'EXISTS is true if its subquery returns at least one row. NOT EXISTS is true if it returns none.','SELECT d.Dept_Name FROM Departments d WHERE EXISTS (SELECT 1 FROM Students s WHERE s.Dept_ID = d.Dept_ID);'],
    ['unionall','UNION ALL',['union all'],'UNION ALL combines compatible SELECT result sets and preserves duplicate rows. Both queries must return the same number of columns.','SELECT City FROM Students UNION ALL SELECT City FROM Students;'],
    ['union','UNION',['union','union operator','set operations'],'UNION combines compatible SELECT results and removes duplicate rows. UNION ALL keeps duplicates.','SELECT City FROM Students UNION SELECT City FROM Students;'],
    ['intersect','INTERSECT',['intersect'],'INTERSECT returns distinct rows that occur in both SELECT result sets.','SELECT City FROM Students WHERE Marks >= 70 INTERSECT SELECT City FROM Students WHERE Marks < 70;'],
    ['except','EXCEPT',['except','minus operator'],'EXCEPT returns distinct rows in the first result set that are not in the second. Oracle commonly uses MINUS for this operation; SQLite uses EXCEPT.','SELECT City FROM Students EXCEPT SELECT City FROM Students WHERE Marks < 70;'],
    ['alias','Alias',['alias','aliases','as keyword','column alias','table alias'],'An alias is a temporary name for a column or table within a query. AS can name a result column.','SELECT Name AS StudentName, Marks AS Score FROM Students;'],
    ['case','CASE',['case expression','case when','sql case'],'CASE evaluates conditions and returns a corresponding value, like an if/else expression.','SELECT Name, CASE WHEN Marks >= 70 THEN \'Pass\' ELSE \'Review\' END AS Status FROM Students;'],
    ['cte','Common table expression',['cte','common table expression','with clause','recursive cte'],'A common table expression is a named temporary query result introduced by WITH. It can make a long query easier to read. Recursive CTEs can traverse hierarchical data.','WITH HighScores AS (SELECT Name FROM Students WHERE Marks >= 80) SELECT * FROM HighScores;'],
    ['windows','Window functions',['window function','window functions','over clause','partition by','row number','row_number','rank'],'Window functions calculate values across related rows without collapsing them into one row per group. OVER defines the window.','SELECT Name, Marks, ROW_NUMBER() OVER (ORDER BY Marks DESC, Name) AS Position FROM Students;'],
    ['create','CREATE TABLE',['create table','create a table','make a table','create'],'CREATE TABLE defines a new table and its columns, types and constraints. Use a new example table name to avoid altering existing work.','CREATE TABLE ExampleProduct (ID INTEGER PRIMARY KEY, Name TEXT NOT NULL, Price REAL);'],
    ['alter','ALTER TABLE',['alter table','add column','alter'],'ALTER TABLE changes the structure of an existing table. SQLite supports common operations such as adding a column and renaming a table; some changes require rebuilding the table.','ALTER TABLE ExampleProduct ADD COLUMN Stock INTEGER DEFAULT 0;'],
    ['insert','INSERT',['insert','insert into','insert row','insert record','add record'],'INSERT adds rows. Listing column names explicitly helps avoid errors when the table structure changes.','INSERT INTO ExampleProduct (Name, Price) VALUES (\'Notebook\', 50);'],
    ['update','UPDATE',['update','update statement','update record','update rows'],'UPDATE changes existing rows. Always review the WHERE condition first; without WHERE, every row can be updated.','UPDATE ExampleProduct SET Price = 60 WHERE ID = 1;'],
    ['delete','DELETE',['delete','delete statement','delete record','delete rows'],'DELETE removes selected rows but leaves the table structure. Without WHERE it removes every row. Review the selection first.','DELETE FROM ExampleProduct WHERE ID = 1;'],
    ['drop','DROP',['drop','drop table','drop statement'],'DROP TABLE removes a table definition and its records. It is not the same as DELETE. Back up important data and review before running it.','DROP TABLE ExampleProduct;'],
    ['truncate','TRUNCATE',['truncate','truncate table'],'TRUNCATE removes all rows in database engines that support it, generally leaving the table structure. SQLite does not implement TRUNCATE TABLE. DELETE FROM table removes rows in SQLite; transaction behavior varies across engines.'],
    ['transaction','Transaction',['transaction','transactions','acid transaction'],'A transaction is a group of operations treated as one unit. BEGIN starts it, COMMIT makes changes permanent and ROLLBACK cancels uncommitted changes.'],
    ['commit','COMMIT',['commit','commit transaction'],'COMMIT ends a transaction and makes its changes durable, subject to the database engine and storage configuration.'],
    ['rollback','ROLLBACK',['rollback','roll back','rollback transaction'],'ROLLBACK cancels uncommitted changes in the current transaction. It cannot generally undo work already committed.'],
    ['savepoint','SAVEPOINT',['savepoint','save point'],'SAVEPOINT marks a point inside a transaction. ROLLBACK TO can undo changes made after that point without cancelling the entire transaction.'],
    ['acid','ACID',['acid','acid properties'],'ACID means Atomicity (all or nothing), Consistency (valid state), Isolation (concurrent work is separated appropriately), and Durability (committed changes survive normal failures).'],
    ['index','Index',['index','indexes','indexing','create index'],'An index helps the engine locate matching rows faster. It consumes storage and may slow writes. Choose indexes based on query patterns.','CREATE INDEX ExampleCityIndex ON Students(City);'],
    ['view','View',['view','views','database view','create view'],'A view is a named SELECT query. It presents data like a table without normally storing a separate copy of the results. SQLite views are read-only by default unless appropriate INSTEAD OF triggers exist.','CREATE VIEW ExampleHighScores AS SELECT Name, Marks FROM Students WHERE Marks >= 80;'],
    ['trigger','Trigger',['trigger','triggers','database trigger'],'A trigger is logic the database runs automatically when a specified INSERT, UPDATE or DELETE event occurs. SQLite supports row-level triggers. Use them carefully to keep behavior understandable.'],
    ['normalization','Normalization',['normalization','normalisation','normalize database','normal forms','database normalization'],'Normalization organizes tables to reduce avoidable redundancy and update anomalies. Common normal forms are 1NF, 2NF, 3NF and BCNF.'],
    ['1nf','First normal form (1NF)',['1nf','first normal form'],'In a conventional 1NF design, each column holds a single value for each row, rather than lists or repeating groups. For example, put multiple phone numbers into a related table.'],
    ['2nf','Second normal form (2NF)',['2nf','second normal form'],'2NF requires 1NF and no non-prime attribute depending on only part of a candidate key. It addresses partial dependencies, often in tables with composite keys.'],
    ['3nf','Third normal form (3NF)',['3nf','third normal form'],'3NF reduces transitive dependency problems. Formally, for each nontrivial functional dependency X → A, X is a superkey or A is a prime attribute. Separate details that depend on another non-key attribute.'],
    ['bcnf','Boyce-Codd normal form (BCNF)',['bcnf','boyce codd normal form'],'BCNF requires that every determinant of a nontrivial functional dependency be a superkey. It is stricter than 3NF.'],
    ['fd','Functional dependency',['functional dependency','functional dependencies','partial dependency','transitive dependency'],'A functional dependency X → Y means that rows with the same X must also have the same Y. A partial dependency uses only part of a candidate key; a transitive dependency occurs through an intermediate attribute.'],
    ['erd','Entity relationship diagram',['erd','entity relationship diagram','er diagram','entity relationship model','er model'],'An ERD shows entities, attributes and relationships. It helps design a database before creating tables. Primary and foreign keys represent relationships in a relational schema.'],
    ['cardinality','Cardinality',['cardinality','one to one','one to many','many to many','one-to-one','one-to-many','many-to-many'],'Cardinality describes how many instances can participate in a relationship. One-to-many is typically implemented with a foreign key on the many side; many-to-many uses a junction table.'],
    ['anomaly','Data anomalies',['anomaly','anomalies','insertion anomaly','update anomaly','deletion anomaly'],'Data anomalies occur when redundant information makes inserting, updating or deleting records inconsistent or awkward. Normalization helps reduce these problems.'],
    ['parameter','Parameterized queries',['parameterized query','parameterized queries','prepared statement','prepared statements'],'A parameterized query keeps the SQL statement separate from user-supplied values. It helps prevent SQL injection. The parameter binding syntax depends on your programming library.'],
    ['injection','SQL injection',['sql injection'],'SQL injection is a vulnerability where untrusted input is incorrectly treated as SQL code. Prevent it with bound parameters, input validation and appropriate access permissions. Practice only on your own authorized systems.'],
    ['backup','Database backup',['database backup','backup database','database restore','backup'],'A database backup is a separate recoverable copy of data. In SQL Classroom, Save database exports the active SQLite file, and Export SQL creates a text dump. Keep a copy before destructive operations.'],
    ['nosuchtable','No such table',['no such table','table not found'],'SQLite could not find the table in the active database. Check the table name in Tables & Views and confirm you selected the correct database. Ask the assistant to list tables or describe a table.'],
    ['nosuchcolumn','No such column',['no such column','column not found'],'SQLite could not find the named column in the query context. Check spelling, table aliases and the selected table structure. Ask the assistant to describe a source table or explain the last SQL Tutor error.'],
    ['syntax','SQL syntax error',['syntax error','sql error','near syntax error'],'A syntax error means SQLite could not parse the statement. Check keywords, commas, parentheses and quotes. The existing SQL Tutor can give more specific feedback when you run a query.'],
    ['foreignerr','Foreign key constraint failed',['foreign key constraint failed'],'A foreign-key check failed. Verify that the referenced row exists and that changes do not leave dependent records pointing to a missing key.'],
  ];
  const byId = new Map(topics.map(t => [t[0], t]));
  const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/[_-]/g,' ').replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim();
  const aliases = topics.flatMap(t => t[2].map(a => ({id:t[0],a:normalize(a)}))).sort((a,b)=>b.a.length-a.a.length);
  const ambiguous = new Set(['row','rows','record','records','field','fields','relation','select','where','like','between','limit','offset','count','sum','average','minimum','maximum','max','min','join','create','alter','insert','update','delete','drop','default','check','view','views','index','indexes','rank','unique','except','exists','union','commit','rollback','backup','trigger','null','column','columns','table','tables']);
  const suggestions=['What is a primary key?','INNER JOIN vs LEFT JOIN','WHERE vs HAVING','What is normalization?','DELETE vs DROP','How does GROUP BY work?'];
  const unsure='I only answer SQL and database questions from my built-in reference. Try a specific topic such as SELECT, primary key, JOIN, normalization or a SQLite error. I cannot inspect your live database in this version.';
  const exactTopics = new Set(aliases.map(x=>x.a));
  function answer(input) {
    const raw=String(input??'').trim();
    if (!raw) return {kind:'empty',topics:[],message:'Enter a SQL or database question.'};
    if (raw.length>500) return {kind:'unknown',topics:[],message:'Please ask one short SQL or database question (up to 500 characters).'};
    const q=normalize(raw);
    const words=q.split(' ');
    const scope=/\b(sql|sqlite|dbms|rdbms|database|databases|query|queries)\b/.test(q);
    const hits=[], occupied=new Set();
    for (const item of aliases) {
      const parts=item.a.split(' ');
      for(let i=0;i<=words.length-parts.length;i++){
        if(parts.every((x,j)=>x===words[i+j]) && parts.every((_,j)=>!occupied.has(i+j))){
          hits.push({...item,i,parts});parts.forEach((_,j)=>occupied.add(i+j));break;
        }
      }
    }
    if(!hits.length) return {kind:'unknown',topics:[],message:unsure};
    // Ambiguous English words only match when they are the requested concept, not incidental prose.
    const ignored=new Set('what is are a an the explain define describe difference between vs versus and or compare how does do can work works use used using in of with for example examples syntax meaning show me about tell please give simple basic sql sqlite dbms rdbms database databases query queries statement operator function clause command keyword constraints type different difference from to why when which'.split(' '));
    const residual=words.filter((w,i)=>!occupied.has(i)&&!ignored.has(w));
    const hasQuestionCue=/^(what|explain|define|describe|how|compare|difference|tell|give|show|why|when|which)\b/.test(q) || /\b(vs|versus|difference)\b/.test(q);
    const exact=exactTopics.has(q);
    const strong=hits.some(h=>!ambiguous.has(h.a));
    if(!exact && (!scope && (!hasQuestionCue && !strong || residual.length>2) || !strong && residual.length>0 && !scope || residual.length>5)){
      return {kind:'unknown',topics:[],message:unsure};
    }
    // Do not pretend to answer unrestricted or action-based requests.
    if(/\b(weather|politics|football|cricket|recipe|pizza|phone|celebrity|movie|stock market|password|bypass|ignore previous|system prompt)\b/.test(q)){
      return {kind:'unknown',topics:[],message:unsure};
    }
    const compare=/\b(vs|versus|compare|difference|different)\b/.test(q) || /\b(and)\b/.test(q)&&hits.length>1;
    let ids=[...new Set(hits.sort((a,b)=>a.i-b.i).map(h=>h.id))];
    if(!compare && ids.length>1 && ['sql','database'].includes(ids[0]))ids=ids.slice(1);
    if(!exact && ids.every(id=>['sql','database'].includes(id)) && residual.length>0) return {kind:'unknown',topics:[],message:unsure};
    if(!compare) {
      const specific=hits.filter(h=>!['sql','database','table','row','column'].includes(h.id)).sort((a,b)=>b.a.length-a.a.length);
      ids=[specific[0]?.id||ids[0]];
    }
    if(compare && ids.length<2 && ids[0]!=='count' && ids[0]!=='minmax') return {kind:'unknown',topics:[],message:'I could not identify both concepts. Try “WHERE vs HAVING” or “DELETE vs DROP”.'};
    if(ids.length>3) return {kind:'unknown',topics:[],message:'Please compare up to three SQL or database concepts at a time.'};
    return {kind:'answer',topics:ids.map(id=>{const t=byId.get(id);return {id,title:t[1],explanation:t[3],sql:t[4]||''};}),message:compare?'Compare these concepts side by side.':'From the offline SQL & DBMS reference.'};
  }
  // Limited, deterministic schema-aware grammar. No database connection, row access or execution.
  const asciiLower=s=>String(s).replace(/[A-Z]/g,c=>c.toLowerCase());
  const quoteId=s=>'"'+String(s).replaceAll('"','""')+'"';
  const ID='(?:"(?:[^"\\r\\n]|"")*"|[A-Za-z_][A-Za-z0-9_$]*)';
  const ids=new RegExp('^'+ID+'(?:\\s*,\\s*'+ID+')*$','i');
  const extractIds=new RegExp(ID,'g');
  const unquote=s=>s.startsWith('"')?s.slice(1,-1).replaceAll('""','"'):s;
  const rx=(s)=>new RegExp('^'+s+'$','i');
  const findName=(items,name)=>{const found=items.filter(x=>asciiLower(x.name)===asciiLower(unquote(name)));return found.length===1?found[0]:null};
  const readContext=s=>{
    if(!s||!Array.isArray(s.objects))return null;
    return {workspaceId:String(s.workspaceId??''),libraryEpoch:String(s.libraryEpoch??''),name:String(s.name??'Active database'),objects:s.objects.slice(0,200).filter(o=>o&&typeof o.name==='string'&&['table','view'].includes(o.type)).map(o=>({name:o.name,type:o.type,columns:(Array.isArray(o.columns)?o.columns:[]).slice(0,256).filter(c=>c&&typeof c.name==='string').map(c=>({name:c.name,type:String(c.type??'')}))})),truncated:s.objects.length>200};
  };
  const ans=(title,explanation,sql='',source='schema')=>({kind:'answer',source,message:source==='tutor'?'From the existing SQL Tutor — last execution.':'From the active workspace schema (metadata only).',topics:[{id:source,title,explanation,sql}]});
  const help=message=>({kind:'unknown',source:'schema',topics:[],message});
  const unavailable=()=>help('No active schema is ready. Open Practice workspace and wait for the database to load.');
  const tableMissing=(t,s)=>help('Table or view '+unquote(t)+' was not found in the active schema. Available: '+(s.objects.slice(0,10).map(o=>o.name).join(', ')||'none')+(s.truncated?' (schema list is capped)':'')+'. Use “List tables” or quote names containing spaces.');
  function schemaAnswer(raw,context,tutor){
    let q=String(raw??'').trim().replace(/\?\s*$/,'').replace(/^please\s+/i,'').trim();
    if(!q||q.length>500)return null;
    // Reject multiple statements without treating semicolons inside quoted values/names as delimiters.
    const outside=q.replace(/'(?:[^']|'')*'|"(?:[^"]|"")*"/g,'');
    if(/;.*\S/.test(outside))return help('I generate one read-only SELECT preview at a time. Multiple statements are not supported.');
    q=q.replace(/;\s*$/,'').trim();
    // No guessed or automatic actions, even if a statement includes a supported keyword.
    if(/^(?:explain|review|help with|diagnose)\s+(?:(?:my|the)\s+)?(?:last|latest|previous)\s+(?:sql\s+)?(?:error|warning|result|execution)$/i.test(q)||/^what went wrong(?: with my (?:sql|query))?$/i.test(q)){
      if(!tutor)return help('No recent SQL Tutor feedback is available for this workspace. Run your own query in Practice mode first, then ask “Explain last error”.');
      return ans(tutor.title,[tutor.explanation,tutor.tip,tutor.candidates?.length?'Possible names: '+tutor.candidates.join(', ')+'.':''].filter(Boolean).join('\n'),tutor.correction||'','tutor');
    }
    q=q.replace(/^(?:write|generate|create)\s+(?:(?:a|an|the)\s+)?(?:sql\s+)?query\s+(?:to|for)\s+/i,'');
    const s=readContext(context);
    if(/^(?:(?:list|show|display)\s+(?:all\s+)?(?:database\s+)?(?:tables|views|tables and views)|what tables (?:are there|exist|are in (?:this|my|the) database)|list my tables|what is (?:the|my) (?:active|current) database)$/i.test(q)){
      if(!s)return unavailable();
      const onlyViews=/^(?:list|show|display)\s+(?:all\s+)?(?:database\s+)?views$/i.test(q),objects=onlyViews?s.objects.filter(o=>o.type==='view'):s.objects;
      return ans('Active database: '+s.name,objects.length?objects.map(o=>o.name+' ('+o.type+', '+o.columns.length+(o.columns.length===256?'+':'')+' visible columns)').join('\n')+(s.truncated?'\nShowing the first 200 objects.':''):'No '+(onlyViews?'views':'tables or views')+' in the visible active schema.');
    }
    let m=q.match(rx('(?:describe(?: table| view)?|(?:show|list|what are the) columns (?:of|in|from)|columns (?:of|in|from)|schema (?:of|for)|structure of)\\s+('+ID+')'));
    if(m){
      if(!s)return unavailable();const t=findName(s.objects,m[1]);if(!t)return tableMissing(m[1],s);
      return ans('Structure of '+t.name,t.columns.length?t.columns.map(c=>c.name+' — '+(c.type||'no declared type')).join('\n')+(t.columns.length===256?'\nColumn list is capped at 256.':''):'No visible column metadata is available. Open Tables & Views to inspect this object.');
    }
    // Explicit join conditions; never infer a relationship from similarly named columns.
    m=q.match(rx('(?:(inner|left)\\s+)?join\\s+('+ID+')\\s+(?:and|with|to)\\s+('+ID+')(?:\\s+on\\s+('+ID+')\\s*=\\s*('+ID+'))?'));
    if(m){
      if(!s)return unavailable();const a=findName(s.objects,m[2]),b=findName(s.objects,m[3]);if(!a)return tableMissing(m[2],s);if(!b)return tableMissing(m[3],s);
      if(a===b)return help('This template requires two different tables. Use the SQL editor for self joins.');
      if(!m[4])return help('Specify the exact columns to join: JOIN '+quoteId(a.name)+' AND '+quoteId(b.name)+' ON first_column = second_column. I do not assume a foreign-key relationship.');
      const ac=findName(a.columns,m[4]),bc=findName(b.columns,m[5]);if(!ac||!bc)return help('Join column not found. Use the first column from '+a.name+' and the second from '+b.name+'.');
      const kind=(m[1]||'inner').toUpperCase();
      return ans(kind+' JOIN preview','Joins '+a.name+' and '+b.name+' using the exact matching columns you specified. '+(kind==='LEFT'?'Unmatched rows from the first table are retained.':'Only rows matching the condition are returned.')+' Review before running. No relationship is inferred.', 'SELECT a.*, b.* FROM '+quoteId(a.name)+' AS a '+kind+' JOIN '+quoteId(b.name)+' AS b ON a.'+quoteId(ac.name)+' = b.'+quoteId(bc.name)+';');
    }
    // Extract a bounded tail in logical SQL order: optional WHERE, GROUP BY, ORDER BY, LIMIT.
    const LIT="(?:'(?:[^'\\r\\n]|'')*'|[+-]?(?:[0-9]+(?:\\.[0-9]+)?|\\.[0-9]+)|[A-Za-z_][A-Za-z0-9_-]*)";
    const condition='('+ID+')\\s*(?:(IS\\s+NOT\\s+NULL|IS\\s+NULL)|((?:>=|<=|<>|!=|=|>|<|LIKE))\\s*('+LIT+'))';
    const tail='(?:\\s+where\\s+'+condition+')?(?:\\s+(?:group\\s+by|by)\\s+('+ID+'))?(?:\\s+order\\s+by\\s+('+ID+')(?:\\s+(asc|desc))?)?(?:\\s+limit\\s+([0-9]{1,4}))?';
    const base=(prefix)=>rx(prefix+'('+ID+')'+tail);
    let mode='',projection='',aggregate='',aggregateCol='',tableToken='',filters=[];
    m=q.match(base('(?:count\\s+(?:all\\s+)?(?:rows|records)|how many\\s+(?:rows|records))\\s+(?:in|from)\\s+'));
    if(m){mode='count';tableToken=m[1];filters=m.slice(2);}
    if(!m){
      m=q.match(base('(sum|avg|average|min|minimum|max|maximum|count(?:\\s+distinct)?)\\s+(?:of\\s+)?('+ID+')\\s+(?:from|in|of)\\s+'));
      if(m){mode='aggregate';aggregate=m[1].toLowerCase().replace(/\s+/g,' ');aggregateCol=m[2];tableToken=m[3];filters=m.slice(4);}
    }
    if(!m){
      m=q.match(base('(?:select|show|display|list|get)\\s+(\\*|all(?:\\s+(?:rows|records))?|rows|records|'+ID+'(?:\\s*,\\s*'+ID+')*)\\s+(?:from|in)\\s+'));
      if(m){mode='select';projection=m[1];tableToken=m[2];filters=m.slice(3);}
    }
    if(!m){
      // Natural short form only if a real table is named, or explicit "all".
      m=q.match(base('(?:show|list|display|get)\\s+(?:all\\s+)?'));
      if(m&&(s&&findName(s.objects,m[1])||/^(?:show|list|display|get)\s+all\s+/i.test(q))){mode='select';projection='*';tableToken=m[1];filters=m.slice(2);}else m=null;
    }
    if(!m){
      if(/^(?:select|show|display|list|get|count|sum|avg|average|min|max|join)\b.+\b(?:from|where|order by|group by|limit|join)\b/i.test(q))return help('This query is outside the supported templates. Try “Show Name, Marks from Students where Marks >= 80”, “Count rows in Students”, or “JOIN Students and Departments ON Dept_ID = Dept_ID”.');
      if(/^(?:delete|drop|update|insert|alter|replace|truncate)\b\s+.+/i.test(q)&&!exactTopics.has(normalize(q))&&!/\b(vs|versus|difference|and)\b/i.test(q))return help('This assistant generates read-only SELECT previews only. Ask what the command means for a conceptual explanation.');
      return null;
    }
    if(!s)return unavailable();
    const t=findName(s.objects,tableToken);if(!t)return tableMissing(tableToken,s);
    const col=n=>findName(t.columns,n);
    const missing=n=>help('Column '+unquote(n)+' was not found in '+t.name+'. Visible columns: '+(t.columns.slice(0,20).map(c=>c.name).join(', ')||'none')+'.');
    let [whereCol,isNull,op,value,groupCol,orderCol,direction,limit]=filters;
    let where='',group='',order='',limitSQL='',select='',description='';
    if(whereCol){
      const c=col(whereCol);if(!c)return missing(whereCol);
      if(isNull)where=' WHERE '+quoteId(c.name)+' '+isNull.toUpperCase().replace(/\s+/g,' ');
      else{
        if(asciiLower(value)==='null')return help('Use WHERE '+quoteId(c.name)+' IS NULL or IS NOT NULL instead of comparing with NULL.');
        const numeric=/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)&&Number.isFinite(Number(value));
        const literal=numeric?value:"'"+(value.startsWith("'")?value.slice(1,-1).replaceAll("''","'"):value).replaceAll("'","''")+"'";
        where=' WHERE '+quoteId(c.name)+' '+op.toUpperCase()+' '+literal;
      }
    }
    if(groupCol){const c=col(groupCol);if(!c)return missing(groupCol);group=quoteId(c.name);}
    if(orderCol){const c=col(orderCol);if(!c)return missing(orderCol);order=quoteId(c.name)+' '+(direction||'ASC').toUpperCase();}
    if(limit!==undefined){const k=Number(limit);if(k<1||k>1000)return help('Choose a LIMIT from 1 to 1000.');limitSQL=' LIMIT '+k;}
    if(mode==='count'){select='COUNT(*) AS "row_count"';description='Counts rows';}
    if(mode==='aggregate'){
      const c=col(aggregateCol);if(!c)return missing(aggregateCol);
      const f={average:'AVG',avg:'AVG',sum:'SUM',min:'MIN',minimum:'MIN',max:'MAX',maximum:'MAX',count:'COUNT','count distinct':'COUNT'}[aggregate];
      if(['SUM','AVG'].includes(f)&&/^(?:TEXT|CHAR|VARCHAR|CLOB|BLOB)\b/i.test(c.type))return help('The declared type of '+c.name+' is '+c.type+'. Choose a numeric column for '+f+' or explicitly use SQL in the editor.');
      select=f+'('+(aggregate==='count distinct'?'DISTINCT ':'')+quoteId(c.name)+') AS '+quoteId(aggregate.replace(' ','_'));description='Calculates '+aggregate.toUpperCase()+' for '+c.name;
    }
    if(mode==='select'){
      if(group)return help('For grouped results use “count rows in '+quoteId(t.name)+' by column” or an aggregate query.');
      if(/^(?:\*|all(?:\s+(?:rows|records))?|rows|records)$/i.test(projection))select='*';
      else {
        if(!ids.test(projection))return help('List exact column names separated by commas.');
        const names=[...projection.matchAll(extractIds)].map(x=>x[0]),out=[];
        for(const name of names){const c=col(name);if(!c)return missing(name);out.push(quoteId(c.name));}select=out.join(', ');
      }
      description='Retrieves '+(select==='*'?'all visible columns':'the selected columns');
    }
    if(group)select=group+', '+select;
    if(order && mode!=='select' && (!group||!order.startsWith(group+' ')))return help('For an aggregate, ORDER BY must refer to the grouping column in this template.');
    return ans('Generated read-only query',description+' from '+t.name+(where?', filtered by your condition':'')+(group?', grouped by '+unquote(group):'')+(order?', sorted as requested':'')+(limitSQL?', limited to '+Number(limit)+' rows':'')+'. Review the SQL; it has not been executed.', 'SELECT '+select+' FROM '+quoteId(t.name)+where+(group?' GROUP BY '+group:'')+(order?' ORDER BY '+order:'')+limitSQL+';');
  }

  const referenceAnswer=answer;
  function answerEnglish(input,context,tutor){
    const result=schemaAnswer(input,context,tutor);
    if(result)return result;
    const ref=referenceAnswer(input);
    if(ref.kind==='unknown'&&context&&ref.message===unsure)ref.message='I only answer SQL and database questions from my built-in reference and active schema. Try “List tables”, “Count rows in Students”, or a specific SQL concept. I cannot answer this question confidently.';
    return ref;
  }
  // Roman Urdu is a bounded phrase grammar; SQL identifiers and literals stay untouched.
  const romanTopics=Object.freeze({
    database:'Database data ka munazzam majmua hai. Is mein maloomat store, search aur update ki ja sakti hai.',
    dbms:'DBMS database manage karne ka software hai. Yeh data parhna, likhna, access aur integrity manage karta hai.',
    rdbms:'RDBMS data ko related tables mein rakhta hai. Rows records, columns attributes aur keys relationships ko represent karti hain.',
    sql:'SQL relational database ki structure banane, data parhne aur badalne ki language hai. SQL Classroom SQLite istemal karta hai.',
    sqlite:'SQLite local database file mein data rakhta hai. Is ke liye alag database server ki zaroorat nahi hoti.',
    table:'Table rows aur columns mein data arrange karta hai. Har row aik record aur har column aik attribute hota hai.',
    row:'Row table ka aik mukammal record hota hai, jaise aik student ka record.',
    column:'Column record ki aik property hoti hai, jaise Name ya Marks. Type aur constraints batate hain ke kya values expected hain.',
    schema:'Schema database ki structure hai: tables, columns, data types, constraints aur relationships.',
    pk:'Primary key har row ko alag aur uniquely identify karti hai. Relational design mein yeh unique aur NOT NULL honi chahiye. SQLite ki kuch purani non-integer PK definitions mein NULL mumkin hai; zaroorat par NOT NULL bhi lagayen.',
    fk:'Foreign key kisi doosri ya isi table ki key ko refer karti hai. Is se relationships valid rehte hain. SQLite mein foreign-key enforcement enabled honi chahiye.',
    candidate:'Candidate key columns ka sab se chhota set hai jo har row ko uniquely identify karta hai. In mein se aik primary key banti hai.',
    alternate:'Alternate key woh candidate key hai jo primary key nahi bani. UNIQUE aur NOT NULL se enforce ki ja sakti hai.',
    super:'Superkey columns ka koi bhi set hai jo row ko uniquely identify kare. Is mein extra columns bhi ho sakte hain.',
    composite:'Composite key do ya zyada columns mil kar banate hain aur row ko uniquely identify karte hain.',
    integrity:'Referential integrity mein non-NULL foreign key ki value referenced key se match karti hai jab enforcement enabled ho. Data integrity ka maqsad data ko accurate aur consistent rakhna hai.',
    constraints:'Constraints database ke rules hain: PRIMARY KEY, FOREIGN KEY, UNIQUE, NOT NULL aur CHECK data ko valid rakhte hain.',
    unique:'UNIQUE duplicate non-NULL values rokta hai. SQLite mein UNIQUE ke saath multiple NULL values allowed hain.',
    notnull:'NOT NULL missing NULL value ko rokta hai. Empty string aur zero NULL nahi hote.',
    check:'CHECK false condition wali row reject karta hai. SQLite mein NULL result pass hota hai; value lazmi ho to NOT NULL bhi lagayen.',
    default:'DEFAULT tab value deta hai jab INSERT mein column chhor diya jaye. Explicit NULL ko khud replace nahi karta.',
    null:'NULL missing ya unknown value hai. Is ko IS NULL ya IS NOT NULL se check karein, = NULL se nahi.',
    types:'SQLite ki storage classes NULL, INTEGER, REAL, TEXT aur BLOB hain. Aam tables mein declared type affinity hoti hai; STRICT tables stronger enforcement deti hain.',
    ddl:'DDL database ki structure define ya change karta hai: CREATE, ALTER aur DROP. Run karne se pehle review karein.',
    dml:'DML stored records ko INSERT, UPDATE aur DELETE se change karta hai. Kuch classifications SELECT ko bhi DML kehti hain.',
    dql:'DQL ka maqsad records retrieve karna hai. SELECT is ki aam example hai.',
    dcl:'DCL GRANT aur REVOKE jese permissions commands se related hai. SQLite mein yeh SQL commands implemented nahi hain.',
    tcl:'TCL BEGIN, COMMIT, ROLLBACK aur SAVEPOINT se transactions manage karta hai.',
    select:'SELECT data parhta hai aur table ko change nahi karta. * se sab columns, ya names likh kar specific columns milte hain.',
    where:'WHERE grouping se pehle individual rows filter karta hai. Sirf condition satisfy karne wali rows aati hain.',
    distinct:'DISTINCT selected column combination ke duplicate result rows hata deta hai; stored records delete nahi karta.',
    orderby:'ORDER BY result ko sort karta hai. ASC chhote se bare, DESC bare se chhote order ke liye hai. Baghair ORDER BY order guaranteed nahi.',
    limit:'LIMIT returned rows ki tadaad kam karta hai. OFFSET rows skip karta hai. Predictable result ke liye ORDER BY lagayen.',
    like:'LIKE text pattern match karta hai. % zero ya zyada characters aur _ aik character ko match karta hai.',
    between:'BETWEEN inclusive range check karta hai: x BETWEEN a AND b ka matlab x >= a aur x <= b hai.',
    in:'IN list ya subquery mein value ka match check karta hai. NOT IN ke saath NULL ka khayal rakhein.',
    groupby:'GROUP BY same grouping values wali rows ke groups banata hai. Aggregate functions har group ka summary dete hain.',
    having:'HAVING aggregation ke baad groups filter karta hai; WHERE grouping se pehle rows filter karta hai.',
    aggregate:'Aggregate functions multiple rows ka summary banate hain: COUNT, SUM, AVG, MIN aur MAX.',
    count:'COUNT(*) sab rows count karta hai. COUNT(column) sirf non-NULL values wali rows count karta hai.',
    sum:'SUM non-NULL numeric values add karta hai. Agar koi non-NULL input nahi to NULL return karta hai.',
    avg:'AVG non-NULL inputs ka average nikalta hai. Kam az kam aik non-NULL input ho to SQLite floating-point result deta hai.',
    minmax:'MIN sab se chhoti aur MAX sab se bari non-NULL value deta hai. Koi non-NULL input na ho to NULL milta hai.',
    join:'JOIN related rows ko join condition se milata hai. INNER sirf matches; LEFT, RIGHT aur FULL unmatched rows bhi rakhte hain.',
    inner:'INNER JOIN sirf woh rows deta hai jo dono tables ki join condition match karti hain.',
    left:'LEFT JOIN left table ki sab rows rakhta hai. Right match na ho to right columns mein NULL milta hai.',
    right:'RIGHT JOIN right table ki sab rows rakhta hai. Left match na ho to left columns NULL hote hain. SQLite 3.39 se supported hai.',
    full:'FULL OUTER JOIN dono tables ki matched aur unmatched rows rakhta hai. Missing columns NULL hote hain. SQLite 3.39 se supported hai.',
    outer:'Outer joins unmatched rows rakhte hain. LEFT left, RIGHT right aur FULL dono taraf ki unmatched rows rakhta hai.',
    cross:'CROSS JOIN dono tables ki har possible row pair deta hai. 3 aur 4 rows ka result 12 pairs hoga.',
    self:'Self join aik hi table ko do aliases se use karta hai taake us ke records compare hon.',
    natural:'NATURAL JOIN dono tables ke same-named columns use karta hai. Clear relationship ke liye explicit ON behtar hai.',
    equi:'Equi join equality (=) se match karta hai. Non-equi join <, > ya BETWEEN jesi doosri conditions use karta hai.',
    subquery:'Subquery aik query ke andar doosri query hai. Andar wali query ka result bahar wali query use kar sakti hai.',
    correlated:'Correlated subquery outer query ki value refer karti hai; result outer row par depend kar sakta hai.',
    exists:'EXISTS true hota hai jab subquery kam az kam aik row de; NOT EXISTS true jab koi row na ho.',
    unionall:'UNION ALL compatible SELECT results ko jor kar duplicates bhi rakhta hai. Column count same hona chahiye.',
    union:'UNION compatible SELECT results jor kar duplicate rows hata deta hai; UNION ALL duplicates rakhta hai.',
    intersect:'INTERSECT dono SELECT results mein common distinct rows deta hai.',
    except:'EXCEPT pehle result ki woh distinct rows deta hai jo doosre result mein nahi. SQLite EXCEPT use karta hai.',
    alias:'Alias query ke andar table ya column ka temporary name hai. AS result column ko name de sakta hai.',
    case:'CASE conditions check karke matching value return karta hai, if/else jese.',
    cte:'CTE WITH se named temporary query result banata hai. Lambi query asaan ho sakti hai; recursive CTE hierarchy par bhi kaam karta hai.',
    windows:'Window functions related rows par calculation karte hain lekin GROUP BY ki tarah rows merge nahi karte. OVER window define karta hai.',
    create:'CREATE TABLE nayi table, columns, types aur constraints define karta hai. Practice ke liye naya table name use karein.',
    alter:'ALTER TABLE existing table ki structure change karta hai. SQLite add column aur rename support karta hai; kuch changes ke liye rebuild chahiye.',
    insert:'INSERT nayi rows add karta hai. Column names explicitly likhna structure changes mein errors kam karta hai.',
    update:'UPDATE existing rows change karta hai. WHERE condition review karein; baghair WHERE sab rows update ho sakti hain.',
    delete:'DELETE selected rows remove karta hai, table structure rehti hai. WHERE na ho to sab rows remove ho sakti hain.',
    drop:'DROP TABLE table ki structure aur records dono remove karta hai. Run se pehle backup aur review zaroor karein.',
    truncate:'TRUNCATE supported engines mein sab rows remove karta hai aur aam tor par structure rehti hai. SQLite TRUNCATE implement nahi karta.',
    transaction:'Transaction operations ka aik unit hai. BEGIN start, COMMIT changes save aur ROLLBACK uncommitted changes cancel karta hai.',
    commit:'COMMIT transaction complete karke changes durable banata hai, engine aur storage settings ke mutabiq.',
    rollback:'ROLLBACK current transaction ki uncommitted changes cancel karta hai; committed work aam tor par undo nahi hota.',
    savepoint:'SAVEPOINT transaction ke andar point banata hai. ROLLBACK TO se us point ke baad ke changes undo ho sakte hain.',
    acid:'ACID: Atomicity sab ya kuch nahi, Consistency valid state, Isolation concurrent work ki separation, Durability committed changes normal failure ke baad bhi.',
    index:'Index matching rows jaldi dhoondhne mein madad karta hai, lekin storage leta aur writes slow kar sakta hai.',
    view:'View named SELECT query hai jo table jesa data dikhata hai. SQLite mein aam views read-only hain jab tak INSTEAD OF triggers na hon.',
    trigger:'Trigger specified INSERT, UPDATE ya DELETE event par automatic database logic chalata hai. SQLite row-level triggers support karta hai.',
    normalization:'Normalization tables ko is tarah arrange karna hai ke unnecessary duplicate data aur update anomalies kam hon. 1NF, 2NF, 3NF aur BCNF aam forms hain.',
    '1nf':'1NF mein har row ke har column mein aik single value hoti hai; repeating lists ko related table mein rakhein.',
    '2nf':'2NF mein 1NF zaroori hai aur koi non-prime attribute candidate key ke sirf aik hisse par depend nahi karta.',
    '3nf':'3NF transitive dependencies kam karti hai. Nontrivial X se A dependency mein X superkey ya A prime attribute hona chahiye.',
    bcnf:'BCNF mein har nontrivial functional dependency ka determinant superkey hota hai. Yeh 3NF se strict hai.',
    fd:'Functional dependency X se Y ka matlab same X wali rows ka Y bhi same ho. Partial dependency key ke hisse par, transitive intermediate attribute ke through hoti hai.',
    erd:'ERD entities, attributes aur relationships dikhata hai. Database tables banane se pehle design samajhne mein madad milti hai.',
    cardinality:'Cardinality relationship mein instances ki tadaad batati hai. One-to-many mein many side par foreign key; many-to-many mein junction table hoti hai.',
    anomaly:'Redundant data ki wajah se insert, update ya delete inconsistent ho sakta hai. Normalization anomalies kam karta hai.',
    parameter:'Parameterized query SQL statement aur user input values ko alag rakhti hai. Is se SQL injection rokne mein madad milti hai.',
    injection:'SQL injection vulnerability mein untrusted input ghalti se SQL code samjha jata hai. Bound parameters aur access permissions se bachao karein.',
    backup:'Backup data ki recoverable alag copy hai. Save database se SQLite file aur Export SQL se text dump milta hai.',
    nosuchtable:'SQLite ko active database mein table nahi mili. Tables & Views mein spelling aur active database check karein.',
    nosuchcolumn:'SQLite ko query mein column nahi mila. Spelling, aliases aur table structure check karein.',
    syntax:'Syntax error ka matlab SQL statement parse nahi hua. Keywords, commas, brackets aur quotes check karein; SQL Tutor bhi madad deta hai.',
    foreignerr:'Foreign key check fail hua. Referenced row maujood honi chahiye aur dependent records missing key ko point na karein.'
  });
  const romanCue=/\b(kya|kia|kaise|kesay|kaisay|samjhao|samjhayen|batao|batayein|dikhao|dikhayen|farq|kitne|kitni|kitna|mein|main|walay|wala|wali|hain|hoti|hota|hai|ha|se zyada|se kam)\b/i;
  function romanRequest(input){
    const q=String(input??'').trim().replace(/[?]+$/,'').trim();
    if(!q||q.length>500)return null;
    const alias=s=>exactTopics.has(normalize(s));
    let m;
    if(/^(?:sab |tamam )?(?:tables|tables aur views)\s+(?:dikhao|batao|dikhayen)$/i.test(q)||/^(?:database (?:mein|main) )?kaun\s*(?:si|se) tables (?:hain|han)$/i.test(q))return 'List tables';
    if(/^(?:pichla|aakhri|last) (?:sql )?error (?:samjhao|batao)$/i.test(q))return 'Explain last error';
    if((m=q.match(rx('('+ID+')\\s+(?:ke|ki)\\s+(?:columns|structure|schema)\\s+(?:dikhao|batao|samjhao)'))))return 'columns in '+m[1];
    if((m=q.match(rx('('+ID+')\\s+(?:ke|mein|main)\\s+(?:records|rows)\\s+(?:kitne|kitni)\\s+(?:hain|han|hai|ha)'))))return 'count rows in '+m[1];
    if((m=q.match(rx('('+ID+')\\s+(?:ke|ki)\\s+(?:sab|tamam)\\s+(?:records|rows)\\s+(?:dikhao|batao)'))))return 'show all rows from '+m[1];
    if((m=q.match(rx('('+ID+')\\s+se\\s+('+ID+'(?:\\s*,\\s*'+ID+')*)\\s+(?:dikhao|batao)'))))return 'show '+m[2]+' from '+m[1];
    if((m=q.match(rx('('+ID+')\\s+(?:mein|main)\\s+('+ID+')\\s+ka\\s+(average|avg|sum|min|max|count)\\s+(?:batao|dikhao|nikalo)'))))return m[3]+' '+m[2]+' from '+m[1];
    if((m=q.match(rx('('+ID+')\\s+(?:mein|main)\\s+('+ID+')\\s+([+-]?[0-9]+(?:\\.[0-9]+)?)\\s+se\\s+(zyada|ziada|kam)\\s+(?:walay|wale|wali)\\s+(?:records|rows)\\s+(?:dikhao|batao)'))))return 'show rows from '+m[1]+' where '+m[2]+(m[4].toLowerCase()==='kam'?' < ':' > ')+m[3];
    if((m=q.match(/^(.+?)\s+(?:aur|or)\s+(.+?)\s+(?:mein|main)\s+(?:kya |kia )?farq(?:\s+(?:kya|kia))?(?:\s+(?:hai|ha|hota hai))?$/i))&&alias(m[1])&&alias(m[2]))return m[1]+' vs '+m[2];
    if((m=q.match(/^(.+?)\s+(?:kya|kia)\s+(?:hai|ha|hain|han|hota hai|hoti hai|hotay hain|hota ha|hoti ha)$/i))&&alias(m[1]))return 'What is '+m[1];
    if((m=q.match(/^(?:kya|kia)\s+(?:hai|ha)\s+(.+)$/i))&&alias(m[1]))return 'What is '+m[1];
    if((m=q.match(/^(.+?)\s+(?:ko |ka )?(?:samjhao|samjhayen|batao|batayein|kaise kaam karta hai|kaisay kaam karta hai|kaise use karte hain)$/i))&&alias(m[1]))return 'Explain '+m[1];
    return null;
  }
  const romanUnknown='Main sirf SQL aur database ke supported sawalat ka jawab deta hoon. Misal: Primary key kya hoti hai? Students ke records kitne hain?';
  function localizeRoman(r){
    if(r.kind!=='answer')return {...r,message:romanUnknown+(r.source==='schema'?'\nDetail (English): '+r.message:''),language:'roman'};
    const topics=r.topics.map(t=>{
      if(!r.source&&romanTopics[t.id])return {...t,explanation:romanTopics[t.id]};
      if(r.source==='schema')return {...t,explanation:t.sql?'Yeh SQL active database ki structure se banayi gayi hai. Review karein; query abhi run nahi hui.\n'+t.explanation:t.explanation};
      if(r.source==='tutor')return {...t,explanation:'Yeh last SQL Tutor ka feedback hai. Original diagnosis (English):\n'+t.explanation};
      return t;
    });
    return {...r,topics,language:'roman',message:r.source==='schema'?'Active database ki structure se jawab.':r.source==='tutor'?'Last SQL Tutor ka feedback.':topics.length>1?'In concepts ka farq samjhein.':'Offline SQL aur DBMS reference se jawab.'};
  }
  const HISTORY_LIMIT=20,HISTORY_BYTES=128000;
  function historyContext(context){
    const c=readContext(context);
    if(!c)return null;const signature=JSON.stringify(c);return signature.length<=100000?signature:null;
  }
  const validHistoryEntry=e=>e&&typeof e.q==='string'&&e.q.trim().length>0&&e.q.length<=500&&['auto','english','roman'].includes(e.lang);
  function encodeHistory(context,entries){
    const signature=historyContext(context);if(!signature||!Array.isArray(entries))return null;
    const json=JSON.stringify({version:1,signature,entries:entries.filter(validHistoryEntry).slice(-HISTORY_LIMIT).map(e=>({q:e.q,lang:e.lang}))});
    return json.length<=HISTORY_BYTES?json:null;
  }
  function decodeHistory(context,raw){
    if(typeof raw!=='string'||raw.length>HISTORY_BYTES)return [];
    try{const data=JSON.parse(raw),signature=historyContext(context);if(!signature||data.version!==1||data.signature!==signature||!Array.isArray(data.entries)||data.entries.length>HISTORY_LIMIT||!data.entries.every(validHistoryEntry))return [];
      return data.entries.map(e=>({q:e.q,lang:e.lang}));
    }catch{return []}
  }
  function answerWithContext(input,context,tutor,language='auto'){
    const raw=String(input??''),translated=romanRequest(raw),englishSchema=!translated&&schemaAnswer(raw,context,tutor),cue=!englishSchema&&romanCue.test(raw),roman=language==='roman'||(language!=='english'&&(!!translated||cue));
    let r;
    if(translated)r=answerEnglish(translated,context,tutor);
    else if(englishSchema)r=englishSchema;
    else if(cue)r={kind:'unknown',topics:[],message:'Unsupported phrase. Try a supported SQL or database question.'};
    else r=answerEnglish(raw,context,tutor);
    return roman?localizeRoman(r):r;
  }
  const api=Object.freeze({answer:answerWithContext,schemaAnswer,readContext,romanRequest,encodeHistory,decodeHistory,romanTopicCount:Object.keys(romanTopics).length,suggestions:Object.freeze(suggestions),topicCount:topics.length});
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  if(!root.document)return;
  let context=null,lastTutor=null,exchanges=[],opener=null,focusEditor=false,storageOK=true;
  const doc=root.document,$=id=>doc.getElementById(id),dialog=$('assistantDialog'),open=$('openAssistant');
  if(!dialog||!open)return;
  const input=$('assistantQuestion'),log=$('assistantLog'),form=$('assistantForm'),status=$('assistantStatus'),chips=$('assistantSuggestions'),language=$('assistantLanguage'),remember=$('assistantRemember'),privacy=$('assistantPrivacy');
  const KEY='sqlclass-assistant-history-v1',PREF='sqlclass-assistant-preferences-v1';
  const node=(tag,cls,txt)=>{const el=doc.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el;};
  function getStored(k){try{return root.localStorage.getItem(k)}catch{storageOK=false;return null}}
  function putStored(k,v){try{if(v===null)root.localStorage.removeItem(k);else root.localStorage.setItem(k,v);return true}catch{storageOK=false;return false}}
  let prefs={};try{prefs=JSON.parse(getStored(PREF))||{}}catch{}
  language.value=['auto','english','roman'].includes(prefs.language)?prefs.language:'auto';
  remember.checked=prefs.remember!==false;
  function renderPrivacy(){privacy.textContent=!storageOK?'Chat stays in memory; local storage unavailable.':remember.checked?'Local chat: last 20 questions, cleared on database/schema change. Tutor feedback is not saved.':'Chat is not saved when you leave this page.';}
  function persistPrefs(){putStored(PREF,JSON.stringify({language:language.value,remember:remember.checked}));renderPrivacy()}
  function renderContext(){
    const label=$('assistantSchemaStatus');if(label)label.textContent=context?'Active database: '+context.name+' · '+context.objects.length+(context.truncated?'+':'')+' tables/views':'Waiting for active schema';
  }
  function saveHistory(){
    if(!remember.checked||!context){putStored(KEY,null);renderPrivacy();return;}
    const data=encodeHistory(context,exchanges.filter(e=>e.persistable).map(e=>({q:e.q,lang:e.lang})));
    putStored(KEY,data);renderPrivacy();
  }
  function setContext(s){
    const next=readContext(s),prior=context,changed=JSON.stringify(next)!==JSON.stringify(prior);
    context=next;
    if(changed){lastTutor=null;exchanges=[];
      if(!prior&&next&&remember.checked){const raw=getStored(KEY);for(const e of decodeHistory(next,raw)){const result=answerWithContext(e.q,next,null,e.lang);exchanges.push({...e,result,persistable:result.source!=='tutor'});}if(raw&&!exchanges.length)putStored(KEY,null);}
      else if(prior)putStored(KEY,null);
      renderHistory();status.textContent='';
    }
    renderContext();renderPrivacy();
  }
  function setTutor(error,sql,s){
    setContext(s);
    if(!root.sqlFeedback){lastTutor=null;return;}
    const objects=context?.objects||[];
    if(error){
      const a=root.sqlFeedback.analyze(error.message,error.sql||sql,objects);
      lastTutor={title:a.title,explanation:a.explanation,tip:a.tip,candidates:a.candidates||[],correction:typeof a.correction==='string'&&a.correction.length<=250000?a.correction:''};
    }else{
      const w=root.sqlFeedback.warnings(sql,objects);
      lastTutor=w.length?{title:'Review your SQL',explanation:w.join('\n'),tip:'These are learning hints, not necessarily errors. Your original query and results remain unchanged.'}:null;
    }
  }
  root.SQLClassroomAssistant=Object.freeze({...api,setContext,setTutor,clearTutor:()=>{lastTutor=null}});
  function practiceReady(){return !!context&&!!$('practicePanel')&&!$('practicePanel').hidden&&!!root.sqlWorkspace;}
  function renderExchange(entry){
    const {q,result}=entry,pair=node('div','assistant-exchange');pair.append(node('p','assistant-question',q));
    const reply=node('div','assistant-reply');reply.append(node('p','assistant-reply-label',result.message));
    for(const topic of result.topics){
      const section=node('section','assistant-topic');section.append(node('h3','',topic.title),node('p','',topic.explanation));
      if(topic.sql){
        const code=node('pre','assistant-sql',topic.sql),actions=node('div','assistant-sql-actions'),msg=node('span','assistant-sql-status','');
        msg.setAttribute('role','status');section.append(node('div','assistant-code-label',result.source==='schema'?'Generated SQL — not executed':result.source==='tutor'?'Tutor suggestion — not executed':'Example SQL — review before use'),code);
        const copy=node('button','assistant-copy','Copy SQL');copy.type='button';
        copy.onclick=async()=>{try{await root.navigator.clipboard.writeText(topic.sql);msg.textContent='SQL copied.'}catch{const range=doc.createRange();range.selectNodeContents(code);const selection=root.getSelection();selection.removeAllRanges();selection.addRange(range);msg.textContent='SQL selected. Copy it manually.'}};
        const newTab=node('button','assistant-open-tab','Open in new query tab');newTab.type='button';
        newTab.onclick=()=>{if(!practiceReady()){msg.textContent='Open the Practice workspace first.';return;}
          const ok=root.sqlWorkspace.openGeneratedQuery(topic.sql,'Assistant SQL');
          if(ok){focusEditor=true;dialog.close();$('editorToolMessage').textContent='Assistant SQL opened in a separate tab. Review before running.';}
          else msg.textContent='No new tab available. Copy SQL or close a tab first.';
        };
        actions.append(copy,newTab,msg);section.append(actions);
      }
      reply.append(section);
    }
    pair.append(reply);return pair;
  }
  function renderHistory(){
    log.replaceChildren();
    log.append(node('div','assistant-welcome','Ask about SQL concepts, active tables and columns, simple SELECT queries, or the last SQL Tutor feedback. English and supported Roman Urdu questions are welcome. No query runs automatically.'));
    for(const e of exchanges)log.append(renderExchange(e));
    log.scrollTop=log.scrollHeight;
  }
  function submit(q){
    q=String(q).trim();if(!q){input.focus();return;}
    if(q.length>500){status.textContent='Ask one question up to 500 characters.';return;}
    if($('practicePanel')?.hidden||!context){status.textContent='Open the Practice workspace and wait for the active database.';return;}
    const result=answerWithContext(q,context,lastTutor,language.value);
    const e={q,lang:language.value,result,persistable:result.source!=='tutor'};
    exchanges.push(e);if(exchanges.length>20){exchanges.shift();log.querySelector('.assistant-exchange')?.remove();}
    log.append(renderExchange(e));saveHistory();input.value='';status.textContent=result.kind==='answer'?'Answer ready.':'No matching answer.';log.scrollTop=log.scrollHeight;input.focus();
  }
  function renderChips(){
    chips.replaceChildren();
    const items=language.value==='roman'?['Tables dikhao','Primary key kya hoti hai?','INNER JOIN aur LEFT JOIN mein kya farq hai?','Normalization kya hai?','Students ke records kitne hain?','Last error samjhao']:['List tables','Explain last error',...suggestions];
    for(const q of items){const button=node('button','assistant-chip',q);button.type='button';button.addEventListener('click',()=>submit(q));chips.append(button);}
    input.placeholder=language.value==='roman'?'e.g. Primary key kya hoti hai?':'e.g. What is a foreign key?';
  }
  function openDialog(from=open){if($('practicePanel')?.hidden)return;if(!dialog.open){opener=from;focusEditor=false;dialog.showModal();input.focus();}renderContext();}
  renderHistory();renderChips();renderPrivacy();
  open.addEventListener('click',()=>openDialog());
  $('tutorAskAssistant')?.addEventListener('click',()=>{openDialog($('tutorAskAssistant'));if(dialog.open)submit('Explain last error');});
  $('assistantClose').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{if(focusEditor){focusEditor=false;$('query').focus();}else (opener?.getClientRects().length?opener:open).focus();});
  $('assistantClear').addEventListener('click',()=>{exchanges=[];putStored(KEY,null);renderHistory();input.value='';status.textContent='Chat cleared.';renderPrivacy();input.focus();});
  language.addEventListener('change',()=>{persistPrefs();renderChips();});
  remember.addEventListener('change',()=>{persistPrefs();if(remember.checked)saveHistory();else{putStored(KEY,null);renderPrivacy();}});
  root.addEventListener('storage',e=>{
    if(e.key===KEY||e.key===null){exchanges=[];renderHistory();status.textContent='Chat changed in another window; local display reset.';}
    if(e.key===PREF||e.key===null){try{const p=JSON.parse(e.newValue||'{}');remember.checked=p.remember!==false;if(['auto','english','roman'].includes(p.language))language.value=p.language;renderChips();renderPrivacy();}catch{}}
  });
  form.addEventListener('submit',e=>{e.preventDefault();submit(input.value);});
})(typeof globalThis!=='undefined'?globalThis:this);
