import sys, re, pathlib
root = pathlib.Path(__file__).parent
src = root/'src'
css = (src/'style.css').read_text(encoding='utf-8')
js = '\n'.join((src/f).read_text(encoding='utf-8') for f in ['engine.js','core.js','docs.js','ui.js'])
js = js.replace('</script', '<\\/script')
shell = (root/'shell.html').read_text(encoding='utf-8')
frag = shell.replace('/*CSS*/', css).replace('/*JS*/', js)
(root/'dist').mkdir(exist_ok=True)
(root/'dist'/'artifact.html').write_text(frag, encoding='utf-8')
full = ('<!doctype html>\n<html lang="th">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n</head>\n<body>\n' + frag + '\n</body>\n</html>\n')
(root/'dist'/'index.html').write_text(full, encoding='utf-8')
print('artifact.html', len(frag.encode()), 'bytes; index.html', len(full.encode()), 'bytes')
