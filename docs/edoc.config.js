// 当前文档预览。封存 release HTML 不使用此输出路径重建。
export default {
  projectId: 'jmake',
  title: 'Jmake 使用手册与当前 API',
  documents: ['docs/index.mdoc', 'docs/guide', 'docs/reference', 'docs/spec',
    'docs/agent/routes.md', 'docs/quality/README.md', 'docs/plan/index.mdoc',
    'docs/development/index.mdoc'],
  output: {html: 'docs/preview/index.html'}
}
