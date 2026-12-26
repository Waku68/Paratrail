// Safari から共有したときに、iOS が開いているページの中で動かす。ページの題名とリンクだけを返す（ほかは読まない）。
// 使うのは ShareReader.loadPage。ファイルの名前は Info.plist の NSExtensionJavaScriptPreprocessingFile。
var PageInfo = function () {};
PageInfo.prototype = {
  run: function (args) {
    args.completionFunction({ title: document.title || '', url: document.URL || '' });
  },
};
var ExtensionPreprocessingJS = new PageInfo();
