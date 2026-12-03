import ts from 'typescript';

// Translate text where React renders it, without mutating React's DOM or touching data/input values.
export function localizeSiteCopy() {
  return {
    name: 'lucid-site-copy', enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('.tsx') || !(/\/src\/pages\//.test(id) || /\/src\/components\/(?:[^/]+\.tsx|ui\/[A-Z][^/]*\.tsx)$/.test(id))) return null;
      if (/WebsiteSettings|CountUp|zService|zServices/.test(id)) return null;
      const sf = ts.createSourceFile(id, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      let changed = false;
      const domTag = name => !['style','script','textarea'].includes(name) && (/^[a-z]/.test(name) || name.startsWith('motion.') || ['Link','NavLink'].includes(name));
      const wrapper = (name, attr, expression) => ts.factory.createJsxSelfClosingElement(ts.factory.createIdentifier(name), undefined,
        ts.factory.createJsxAttributes([ts.factory.createJsxAttribute(ts.factory.createIdentifier(attr),ts.factory.createJsxExpression(undefined,expression))]));
      function jsxWhitespace(text) {
        const lines=text.replace(/\t/g,' ').split(/\r\n|\n|\r/);let last=-1;lines.forEach((s,i)=>{if(/[^ ]/.test(s))last=i;});let out='';
        lines.forEach((line,i)=>{let s=line;if(i!==0)s=s.replace(/^ +/,'');if(i!==lines.length-1)s=s.replace(/ +$/,'');if(s){out+=s;if(i!==last)out+=' ';}});
        return out.replace(/&amp;/g,'&').replace(/&nbsp;/g,'\u00a0').replace(/&quot;/g,'"').replace(/&#39;/g,"'");
      }
      const result = ts.transform(sf, [context => root => {
        function visit(node) {
          if (ts.isJsxText(node)) {
            const parent=node.parent;
            if (ts.isJsxElement(parent)&&domTag(parent.openingElement.tagName.getText(sf))&&/[\p{L}]/u.test(node.text)) {
              changed=true;return wrapper('LucidText','source',ts.factory.createStringLiteral(jsxWhitespace(node.text)));
            }
          }
          if(ts.isJsxExpression(node)&&node.expression&&ts.isJsxElement(node.parent)&&domTag(node.parent.openingElement.tagName.getText(sf))&&!ts.isArrowFunction(node.expression)&&!ts.isFunctionExpression(node.expression)){
            changed=true;return wrapper('LucidValue','value',ts.visitNode(node.expression,visit));
          }
          if(ts.isJsxElement(node)||ts.isJsxSelfClosingElement(node)){
            const element=ts.visitEachChild(node,visit,context);const opening=ts.isJsxElement(node)?node.openingElement:node;
            if(domTag(opening.tagName.getText(sf))&&opening.attributes.properties.some(a=>ts.isJsxAttribute(a)&&['aria-label','alt','title','placeholder'].includes(a.name.getText(sf)))){
              changed=true;return ts.factory.createJsxElement(ts.factory.createJsxOpeningElement(ts.factory.createIdentifier('LucidAttributes'),undefined,ts.factory.createJsxAttributes(opening.attributes.properties.filter(a=>ts.isJsxAttribute(a)&&a.name.getText(sf)==='key'))),[ts.factory.createJsxExpression(undefined,element)],ts.factory.createJsxClosingElement(ts.factory.createIdentifier('LucidAttributes')));
            }
            return element;
          }
          return ts.visitEachChild(node,visit,context);
        }
        return ts.visitNode(root,visit);
      }]);
      if(!changed){result.dispose();return null;}
      const output=ts.createPrinter().printFile(result.transformed[0]);result.dispose();
      return {code:'import { LocalizedText as LucidText, LocalizedValue as LucidValue, LocalizedAttributes as LucidAttributes } from "/src/i18n/LanguageProvider";\n'+output,map:null};
    },
  };
}
