const { test } = require('node:test');
const assert = require('node:assert/strict');
const rag = require('./templates/rag-delta-to-vector-db.json');
const bids = require('./templates/pncp-daily-alerts-telegram.json');

function params(flow, name) {
  return flow.nodes.find(n => n.name === name).parameters;
}

function items(rows, mode = 'runOnceForAllItems') {
  const entries = rows.map(json => ({ json }));
  if (mode === 'runOnceForEachItem') {
    return {
      item: entries[0],
      first: () => { throw new Error("Can't use .first() in runOnceForEachItem mode"); },
      all: () => { throw new Error("Can't use .all() in runOnceForEachItem mode"); },
    };
  }
  return {
    first: () => entries[0],
    all: () => entries,
    get item() { throw new Error("Can't use .item in runOnceForAllItems mode"); },
  };
}

// Exercise the exported Code nodes without network calls. Offset-free test dates use BRT.
function run(flow, name, rows, refs = {}) {
  const node = flow.nodes.find(n => n.name === name);
  const mode = node.parameters.mode || 'runOnceForAllItems';
  const lookup = key => items([refs[key]].flat(), mode);
  const clock = { fromISO: (date, options) => {
    assert.equal(options.zone, 'America/Sao_Paulo');
    const ms = Date.parse(date + (/(Z|[+-]\d\d:\d\d)$/.test(date) ? '' : '-03:00'));
    return { isValid: Number.isFinite(ms), toMillis: () => ms };
  }};
  const fn = new Function('$input', '$', '$execution', '$runIndex', 'DateTime', node.parameters.jsCode);
  return fn(items(rows, mode), lookup, { id: '42' }, 0, clock).map(item => item.json);
}

function targets(flow, name, index = 0) {
  return flow.connections[name].main[index].map(edge => edge.node);
}

for (const flow of [rag, bids]) {
  test(flow.name, () => {
    assert.equal(flow.settings.timezone, 'America/Sao_Paulo');
    const names = new Set(flow.nodes.map(n => n.name));
    assert.equal(names.size, flow.nodes.length);
    assert.equal(new Set(flow.nodes.map(n => n.id)).size, names.size);
    for (const [source, outputs] of Object.entries(flow.connections)) {
      assert.ok(names.has(source), source);
      for (const edge of Object.values(outputs).flat(2)) assert.ok(names.has(edge.node), edge.node);
    }
    for (const node of flow.nodes) {
      assert.ok(!node.credentials);
      if (node.parameters.jsCode) {
        new Function(node.parameters.jsCode);
        const mode = node.parameters.mode || 'runOnceForAllItems';
        if (mode === 'runOnceForAllItems') {
          assert.doesNotMatch(node.parameters.jsCode, /\.item\b/, node.name);
        }
      }
      if (node.type === 'n8n-nodes-base.httpRequest') {
        assert.doesNotMatch(JSON.stringify(node.parameters), /\$\('Validate Page'\)\.item\b/, node.name);
      }
      for (const [, ref] of JSON.stringify(node.parameters).matchAll(/\$\('([^']+)'\)/g))
        assert.ok(names.has(ref), ref);
    }
    const note = flow.nodes[0].parameters.content;
    assert.ok(note.split(/\s+/).length <= 300 && note.split(/\s+/).length >= 100);
    assert.match(note, /https:\/\/apify\.com\/kanavra\//);
    assert.deepEqual(targets(flow, 'Replay Saved Dataset?'), ['Read Saved Dataset']);
    assert.equal(flow.nodes.find(n => n.name === 'Read Saved Dataset').alwaysOutputData, true);
  });
}

const url = 'https://example.org/doc';
const page = { url, status: 'modified', chunks: [{ text: 'A' }, { text: 'B' }] };
const validate = data => run(rag, 'Validate Page', [data])[0];

test('RAG uses a supported AI Agent and complete n8n request body expressions', () => {
  const agent = rag.nodes.find(n => n.type === '@n8n/n8n-nodes-langchain.agent');
  assert.ok(agent.typeVersion >= 2, 'n8n 3 removed AI Agent v1');
  for (const { name, parameters: { jsonBody } } of rag.nodes) {
    if (!jsonBody?.startsWith('={{')) continue;
    // n8n stops at the first closing delimiter, even inside a nested object literal.
    assert.equal(jsonBody.indexOf('}}'), jsonBody.length - 2, name);
  }
});

test('Invalid changes preserve points and deletion has a separate path', () => {
  for (const data of [{ ...page, chunks: [] }, { ...page, chunks: [{}] }, { ...page, status: 'error' }])
    assert.equal(validate(data).status, 'skipped');
  assert.equal(validate({ url, status: 'deleted' }).status, 'deleted');
  assert.deepEqual(targets(rag, 'Usable Change?', 1), ['Process Each Page']);
  assert.deepEqual(targets(rag, 'Needs Embeddings?', 1), ['Remove Deleted URL']);
  assert.deepEqual(targets(rag, 'Process Each Page'), ['Summarize Verified Changes']);
});

test('Incomplete writes block cleanup and replacement excludes the verified revision', () => {
  const valid = validate(page);
  const refs = { 'Validate Page': valid, 'Write New Revision': { result: { status: 'completed' } } };
  const embed = index => ({ index, embedding: Array(1536).fill(index) });
  const build = data => run(rag, 'Build Revision Points', [{ data }], refs)[0].points;
  assert.throws(() => build([embed(0)]));
  assert.throws(() => build([embed(0), embed(0)]));
  const points = build([embed(1), embed(0)]);
  assert.equal(points[1].vector[0], 1);
  assert.equal(points[1].payload.metadata.sourceUrl, url);
  assert.notEqual(points[0].id, points[1].id);
  const verify = count => run(rag, 'Verify Revision', [{ result: { count } }], refs);
  assert.throws(() => verify(1));
  assert.equal(verify(2)[0].revision, valid.revision);
  refs['Write New Revision'].result.status = 'acknowledged';
  assert.throws(() => verify(2));
  assert.deepEqual(targets(rag, 'Verify Revision'), ['Remove Prior Revisions']);
  const body = params(rag, 'Remove Prior Revisions').jsonBody;
  const { filter } = JSON.parse(new Function('$', 'return ' + body.slice(3,-2))(key => items([refs[key]])));
  assert.equal(filter.must[0].match.value, url);
  assert.equal(filter.must_not[0].match.value, valid.revision);
  const done = run(rag, 'Confirm Cleanup', [{result:{status:'completed'}}], refs)[0];
  const report = run(rag, 'Summarize Verified Changes', [done, validate({url,status:'error'})],
    {'Workflow Configuration':{qdrantCollection:'demo'}})[0];
  assert.equal(report.points, 2);
  assert.equal(report.counts.skipped, 1);
});

test('Bid scoring handles invalid output, deadlines, escaping and tracker IDs', () => {
  const score = {fitScore:91, priority:'HIGH', recommendedAction:'BID', rationale:'<test>', keyRisks:'A&B'};
  const assess = (output, proposalClosesAt = '2099-03-01T10:00:00') =>
    run(bids, 'Merge Tender & AI Score', [output], {'One Tender at a Time':{pncpControlId:'A', proposalClosesAt}})[0];
  const row = assess({text:JSON.stringify(score)});
  assert.match(row.telegramMessage, /&lt;test&gt;/);
  assert.equal(row.reviewStatus, 'OPEN');
  assert.equal(assess({output:score},'2001-01-01T00:00:00Z').reviewStatus,'CLOSED');
  assert.equal(assess(score,'').reviewStatus,'CHECK_DEADLINE');
  assert.equal(assess({error:'timeout'}).fitScore,null);
  assert.equal(assess({...score,fitScore:101}).reviewStatus,'CHECK_SCORE');
  assert.throws(() => run(bids,'Check Tender IDs',[row,row]));
  const confirm = id => run(bids,'Confirm Tracker Rows',[{pncpControlId:id}],{'Check Tender IDs':[row]});
  assert.throws(() => confirm('B'));
  assert.equal(confirm('A')[0].fitScore,91);
  assert.deepEqual(targets(bids,'One Tender at a Time'),['Check Tender IDs']);
});

test('Qdrant HTTP Request URLs strip trailing slashes from qdrantUrl', () => {
  const qdrantNodes = ['Remove Deleted URL', 'Remove Prior Revisions', 'Write New Revision', 'Count Revision Points'];
  const lookup = () => items([{ qdrantUrl: 'https://cluster.example.io///', qdrantCollection: 'demo' }]);
  for (const name of qdrantNodes) {
    const expr = params(rag, name).url;
    assert.ok(expr.startsWith('={{ '), name);
    const rendered = expr
      .slice(1)
      .replace(/\{\{([^}]+)\}\}/g, (_, js) => String(new Function('$', 'return (' + js + ')')(lookup)));
    assert.match(rendered, /^https:\/\/cluster\.example\.io\/collections\/demo\//, name);
    assert.doesNotMatch(rendered, /\/\/collections\//, name);
  }
});
