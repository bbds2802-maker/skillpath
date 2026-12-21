#!/bin/sh
# 构建运行时目录：静态网页 + Node 教程服务。
set -eu
cd "$(dirname "$0")"

rm -rf dist
mkdir -p dist

node scripts/build-public.mjs --out dist/public
cp -R server dist/server
cat > dist/package.json <<'JSON'
{"name":"skillpath","private":true,"type":"module"}
JSON
cat > dist/run.sh <<'RUN'
#!/bin/sh
exec node server/index.mjs
RUN
chmod +x dist/run.sh

test -f dist/public/learn.html
test -f dist/server/index.mjs
echo "build completed: dist"
