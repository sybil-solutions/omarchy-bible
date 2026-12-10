pragma ComponentBehavior: Bound

import QtQuick
import qs.Commons
import "Model.js" as Model

// A chapter set on pages, a verse to a row. The whole chapter is one rich-text
// document (Model.flowHtml) in which every verse is a block with its number
// hung in a gutter; once it is laid out, Model.paginate works out where each
// block sits and where the pages break, and a page is a window onto exactly
// the blocks it holds. A page never ends inside a verse. One window makes the
// card's single page; two side by side make the spread the full-screen reader
// opens to.
//
// The panel owns where the reader is (book, chapter, selected verse); this
// owns only which page of the chapter is showing, and keeps that page on the
// same verse when the text is set again at another size or width.
Item {
  id: pages

  required property Theme theme

  // ---- What to set -------------------------------------------------------
  property var flow: null
  // Book and chapter. While it stays the same, a new flow (another
  // translation, red letters, a highlight) keeps the page on its verse.
  property string chapterKey: ""
  // "last" opens the next chapter set on its final page, for paging backwards.
  property string landing: ""
  // Printed above the first chapter of a book.
  property bool opener: false
  property string bookTitle: ""
  property string eyebrow: ""
  // The line that opens the chapter ("Psalm 23"); empty for a book of one.
  property string chapterHead: ""
  property bool paragraphs: false
  property bool showVerseNumbers: true
  property bool headings: true
  property int fontSize: 18
  property int columns: 1
  property int selectedVerse: 0
  // Verse number to highlighter index, and the verses that carry a mark.
  property var highlights: ({})
  property var bookmarks: ({})
  property var notes: ({})
  // Whether there is anything to turn to past either end of the chapter.
  property bool canGoBack: true
  property bool canGoForward: true

  // ---- What it reports ---------------------------------------------------
  property int page: 0
  readonly property int pageCount: Math.max(1, pageList.length)
  readonly property int lastShown: Math.min(pageCount, page + columns)
  readonly property string folio: columns > 1 && lastShown > page + 1
    ? (page + 1) + "–" + lastShown + " / " + pageCount
    : (page + 1) + " / " + pageCount
  readonly property bool ready: builtKey !== "" && builtKey === chapterKey

  signal verseClicked(int number)
  signal verseDoubleClicked(int number)
  // A click on a page edge or a turn of the wheel: the panel decides whether
  // that is another page or another chapter.
  signal turnRequested(int direction)
  // Ctrl and the wheel, or a pinch: the text a step larger or smaller.
  signal zoomRequested(int steps)

  // ---- The page ----------------------------------------------------------
  // Leading of 1.6 and half a line between verses: rows that stand apart.
  // A script that stacks marks above and below its letters asks for more.
  readonly property int line: Math.round(fontSize * 1.6 * theme.leading)
  // A translation read right to left is the same page in a mirror: numbers
  // hang on the right, and the first page of a spread is the right-hand one.
  readonly property bool rtl: theme.rtl
  readonly property int verseGap: Math.max(8, Math.round(fontSize * 0.5))
  readonly property int numberColumn: (paragraphs || !showVerseNumbers) ? 0 : Math.round(fontSize * 2.3)
  readonly property int indent: Math.round(fontSize * 1.1)
  readonly property int edgeRoom: Style.space(40)
  readonly property int fold: columns > 1 ? Math.round(fontSize * 3.6) : 0
  // About 62 characters of Literata, however much room there is.
  readonly property int measure: Math.max(120, Math.round(Math.min(fontSize * 30,
    (width - edgeRoom * 2 - fold * (columns - 1)) / columns - numberColumn)))
  readonly property int leafWidth: numberColumn + measure
  readonly property int folioRoom: Style.space(34)
  // A page taller than a book's would be a column, not a page.
  readonly property int pageHeight: Math.max(line * 3, Math.min(height - folioRoom, Math.round(leafWidth * 1.5)))
  readonly property int openerHeight: Math.round(line * (chapterHead !== "" ? 3.7 : 3.3))
  readonly property int numberSize: Math.round(fontSize * 0.72)
  readonly property int labelSize: Math.max(10, Math.round(fontSize * 0.66))
  // The selected verse's wash reaches a little past the text on either side.
  readonly property int washPad: Math.round(fontSize * 0.5)

  property var verseNumbers: []
  property var blockAt: []      // where each block starts in the document
  property var blockInfo: []    // what Model.flowHtml printed
  property var runAt: []        // verse runs inside paragraphs: { pos, block, verse }
  property var verseBounds: ({}) // [topY, bottomY] of each verse in paragraph mode
  property var tops: []
  property var bottoms: []
  property var spans: ({})
  property var pageList: []
  property string builtKey: ""
  property int held: 0
  // The verse the page was last kept on, and the page that put it on. Setting
  // the text again at one size after another holds to this verse while the
  // reader stays on that page: asking each new setting for its first verse
  // instead would walk the page backwards, a verse or two at every size.
  property int kept: 0
  property int keptPage: -1
  // How many pages a spread had when the chapter was last set: what is
  // "showing" is asked of that setting, also while a new one is due.
  property int laidColumns: 1
  property real slide: 0
  property real veil: 1

  // A transparent pixel, stretched to pad the number column. It is a file
  // because the text item reads a local file where it stands, and would
  // hand anything else to the engine's loader from the render thread.
  readonly property string pixel: Qt.resolvedUrl("spacer.png")
  readonly property var figures: ({ "lnum": 1, "tnum": 1 })

  TextMetrics { id: digitProbe; font.family: pages.theme.text; font.pixelSize: pages.numberSize; font.features: pages.figures; text: "0000000000" }
  TextMetrics { id: dashProbe; font.family: pages.theme.text; font.pixelSize: pages.numberSize; font.features: pages.figures; text: "–" }
  readonly property real digitWidth: digitProbe.advanceWidth / 10
  readonly property real dashWidth: dashProbe.advanceWidth

  // ---- Setting the chapter ---------------------------------------------
  function style() {
    var fills = {};
    for (var key in pages.highlights) fills[key] = pages.theme.hex(pages.theme.highlightFill(pages.highlights[key]));
    return {
      line: pages.line,
      gap: pages.verseGap,
      gutter: pages.numberColumn,
      indent: pages.indent,
      numberSize: pages.numberSize,
      labelSize: pages.labelSize,
      digit: pages.digitWidth,
      dash: pages.dashWidth,
      pixel: pages.pixel,
      number: pages.theme.hex(pages.theme.soft),
      soft: pages.theme.hex(pages.theme.soft),
      strong: pages.theme.hex(pages.theme.strong),
      accent: pages.theme.hex(pages.theme.accent),
      iconFont: pages.theme.icons,
      bookmarkGlyph: "",
      noteGlyph: "",
      highlights: fills,
      bookmarks: pages.bookmarks,
      notes: pages.notes,
      chapterHead: pages.chapterHead,
      paragraphs: pages.paragraphs,
      verseNumbers: pages.showVerseNumbers,
      headings: pages.headings,
      selectedVerse: pages.selectedVerse,
      selection: pages.theme.hex(pages.theme.selection),
      rtl: pages.rtl,
      plain: pages.theme.plain
    };
  }

  function clear() {
    // The panel closing leaves no room to set a page in; the verse that was
    // being read is kept so that opening it again turns back to it.
    if (pages.pageList.length && pages.builtKey === pages.chapterKey) pages.held = pages.anchorVerse();
    leafA.fresh();
    leafB.fresh();
    pages.verseNumbers = [];
    pages.blockAt = [];
    pages.blockInfo = [];
    pages.runAt = [];
    pages.verseBounds = ({});
    pages.tops = [];
    pages.bottoms = [];
    pages.spans = ({});
    pages.pageList = [];
    pages.page = 0;
    pages.builtKey = "";
  }

  function schedule() { Qt.callLater(pages.rebuild); }

  function rebuild() {
    if (!pages.flow || !pages.flow.blocks || !pages.flow.blocks.length || pages.width <= 0 || pages.height <= 0) {
      pages.clear();
      return;
    }
    var same = pages.builtKey === pages.chapterKey;
    var anchor = !same ? 0 : pages.pageList.length ? pages.anchorVerse() : pages.held;
    pages.held = 0;

    var result = Model.flowHtml(pages.flow, pages.style());
    var edit = leafA.fresh();
    edit.text = result.html;
    leafB.fresh().text = pages.columns > 1 ? result.html : "";

    // Every block opens with a mark; how far its last line sits below its
    // first is how many lines it took. In paragraph mode each verse run also
    // carries a zero-width mark so clicking and jumping still land on the verse.
    var text = edit.getText(0, edit.length);
    var starts = [], runs = [], blockIdx = -1, runInBlock = 0;
    for (var i = 0; i < text.length; i++) {
      var code = text.charCodeAt(i);
      if (code === 0x2063) {
        starts.push(i);
        blockIdx++;
        runInBlock = 0;
      } else if (code === 0x2062 && blockIdx >= 0 && blockIdx < result.blocks.length) {
        var info = result.blocks[blockIdx];
        var vNum = info.verses && runInBlock < info.verses.length ? info.verses[runInBlock] : info.verse;
        runs.push({ pos: i, block: blockIdx, verse: vNum });
        runInBlock++;
      }
    }
    var counts = [], blockHeadY = [];
    for (var b = 0; b < starts.length; b++) {
      var head = edit.positionToRectangle(starts[b]);
      var foot = edit.positionToRectangle(b + 1 < starts.length ? starts[b + 1] - 1 : edit.length);
      blockHeadY.push(head.y);
      counts.push(Math.max(1, Math.round((foot.y - head.y) / pages.line) + 1));
    }
    var layout = Model.paginate(result.blocks, counts, pages.line, pages.pageHeight,
      pages.opener ? pages.pageHeight - pages.openerHeight : pages.pageHeight);
    var vBounds = {};
    for (var r = 0; r < runs.length; r++) {
      var rv = runs[r].verse;
      if (rv <= 0) continue;
      var rb = runs[r].block;
      var blockEnd = rb + 1 < starts.length ? starts[rb + 1] - 1 : edit.length;
      var runEnd = (r + 1 < runs.length && runs[r + 1].block === rb) ? runs[r + 1].pos - 1 : blockEnd;
      if (runEnd < runs[r].pos) runEnd = runs[r].pos;
      var maxLine = Math.max(0, (counts[rb] || 1) - 1);
      var startLine = Math.max(0, Math.min(maxLine, Math.round((edit.positionToRectangle(runs[r].pos).y - blockHeadY[rb]) / pages.line)));
      var endLine = Math.max(startLine, Math.min(maxLine, Math.round((edit.positionToRectangle(runEnd).y - blockHeadY[rb]) / pages.line)));
      var topY = layout.tops[rb] + startLine * pages.line;
      var botY = layout.tops[rb] + (endLine + 1) * pages.line;
      if (vBounds[rv] === undefined) vBounds[rv] = [topY, botY];
      else {
        if (topY < vBounds[rv][0]) vBounds[rv][0] = topY;
        if (botY > vBounds[rv][1]) vBounds[rv][1] = botY;
      }
    }

    pages.verseNumbers = result.verses;
    pages.blockAt = starts;
    pages.blockInfo = result.blocks;
    pages.runAt = runs;
    pages.verseBounds = vBounds;
    pages.tops = layout.tops;
    pages.bottoms = layout.bottoms;
    pages.spans = layout.spans;
    pages.pageList = layout.pages;

    var target = 0;
    if (same) {
      if (anchor > 0) {
        // Stay on the current page if the anchor verse is still visible on it
        // (e.g. clicking the continuation of a verse split across pages).
        var keep = pages.page < pages.pageList.length && pages.verseOnPages(anchor, pages.page, pages.columns);
        target = keep ? pages.page : pages.pageOfVerse(anchor);
      } else {
        target = pages.page;
      }
    } else if (pages.landing === "last") target = pages.pageCount - 1;
    else if (pages.selectedVerse > 0) target = pages.pageOfVerse(pages.selectedVerse);
    var direction = same ? 0 : (pages.landing === "last" ? -1 : 1);
    pages.landing = "";
    pages.builtKey = pages.chapterKey;
    pages.laidColumns = pages.columns;
    pages.page = pages.snap(target);
    pages.kept = same ? anchor : 0;
    pages.keptPage = same && anchor > 0 ? pages.page : -1;
    if (!same) pages.animate(direction);
  }

  // ---- Pages ----------------------------------------------------------
  function snap(value) {
    var bounded = Math.max(0, Math.min(pages.pageCount - 1, value));
    return Math.floor(bounded / pages.columns) * pages.columns;
  }

  // The page a block begins on.
  function pageOfBlock(index) {
    for (var p = 0; p < pages.pageList.length; p++) if (pages.pageList[p].last >= index) return p;
    return Math.max(0, pages.pageList.length - 1);
  }

  function pageOfVerse(number) {
    var bounds = pages.verseBounds[number];
    if (bounds) {
      var y = bounds[0];
      for (var p = 0; p < pages.pageList.length; p++) {
        if (y < pages.pageList[p].bottom) return p;
      }
      return Math.max(0, pages.pageList.length - 1);
    }
    var span = pages.spans[number];
    return span ? pages.pageOfBlock(span[0]) : 0;
  }

  function verseOnPages(number, startPage, count) {
    if (!pages.spans[number] || !pages.pageList.length) return false;
    var bounds = pages.verseBounds[number];
    if (bounds) {
      var first = pages.pageList[Math.max(0, Math.min(startPage, pages.pageList.length - 1))];
      var last = pages.pageList[Math.max(0, Math.min(startPage + count - 1, pages.pageList.length - 1))];
      return bounds[1] > first.top && bounds[0] < last.bottom;
    }
    var at = pages.pageOfVerse(number);
    return at >= startPage && at < startPage + count;
  }

  function verseShowing(number) {
    return pages.verseOnPages(number, pages.page, pages.laidColumns);
  }

  // The first and last verses that begin on the pages now showing.
  function firstVerseShowing() {
    for (var i = 0; i < pages.verseNumbers.length; i++) if (pages.verseShowing(pages.verseNumbers[i])) return pages.verseNumbers[i];
    return 0;
  }

  function lastVerseShowing() {
    for (var i = pages.verseNumbers.length - 1; i >= 0; i--) if (pages.verseShowing(pages.verseNumbers[i])) return pages.verseNumbers[i];
    return 0;
  }

  // What the page should stay on when the text is set again: the selected
  // verse while it is in view, or else the verse the page opens with (the
  // one still running from the page before, when no verse starts on it).
  function anchorVerse() {
    if (pages.selectedVerse > 0 && pages.verseShowing(pages.selectedVerse)) return pages.selectedVerse;
    if (pages.kept > 0 && pages.keptPage === pages.page && pages.verseShowing(pages.kept)) return pages.kept;
    var first = pages.firstVerseShowing();
    if (first > 0) return first;
    var leaf = pages.pageList[pages.page];
    return leaf && pages.blockInfo[leaf.first] ? pages.blockInfo[leaf.first].verse : 0;
  }

  function turn(direction) {
    var next = pages.page + direction * pages.columns;
    if (next < 0 || next >= pages.pageCount) return false;
    pages.page = next;
    pages.animate(direction);
    return true;
  }

  function showPage(value) {
    var next = pages.snap(value);
    if (next === pages.page) return;
    var direction = next > pages.page ? 1 : -1;
    pages.page = next;
    pages.animate(direction);
  }

  function showVerse(number) {
    if (!pages.spans[number] || pages.verseShowing(number)) return;
    pages.showPage(pages.pageOfVerse(number));
  }

  function animate(direction) {
    turning.stop();
    pages.slide = direction * Style.space(16);
    pages.veil = 0;
    turning.start();
  }

  ParallelAnimation {
    id: turning
    NumberAnimation { target: pages; property: "slide"; to: 0; duration: Style.duration(200); easing.type: Easing.Bezier; easing.bezierCurve: Style.easeOut }
    NumberAnimation { target: pages; property: "veil"; to: 1; duration: Style.duration(160); easing.type: Easing.OutCubic }
  }

  // The verse under a point of a page, or 0 for the space around the text.
  function verseAt(leaf, x, y) {
    var bounds = leaf.bounds;
    if (!bounds || y < leaf.lead || y >= leaf.lead + bounds.bottom - bounds.top) return 0;
    if (!leaf.edit) return 0;
    var position = leaf.edit.positionAt(x, y - leaf.lead + bounds.top);
    var found = -1;
    for (var i = 0; i < pages.blockAt.length; i++) {
      if (pages.blockAt[i] <= position) found = i;
      else break;
    }
    if (found < 0 || !pages.blockInfo[found] || pages.blockInfo[found].heading) return 0;
    if (pages.runAt.length > 0) {
      var hit = 0;
      for (var r = 0; r < pages.runAt.length; r++) {
        if (pages.runAt[r].block !== found) continue;
        if (pages.runAt[r].pos <= position) hit = pages.runAt[r].verse;
        else break;
      }
      if (hit > 0) return hit;
    }
    return pages.blockInfo[found].verse;
  }

  onFlowChanged: schedule()
  onFontSizeChanged: schedule()
  onMeasureChanged: schedule()
  onPageHeightChanged: schedule()
  onColumnsChanged: schedule()
  onHighlightsChanged: schedule()
  onBookmarksChanged: schedule()
  onNotesChanged: schedule()
  onOpenerChanged: schedule()
  onChapterHeadChanged: schedule()
  onParagraphsChanged: schedule()
  onShowVerseNumbersChanged: schedule()
  onHeadingsChanged: schedule()
  onSelectedVerseChanged: if (pages.paragraphs) schedule()
  onDigitWidthChanged: schedule()

  Connections {
    target: pages.theme
    function onSoftChanged() { pages.schedule() }
    function onStrongChanged() { pages.schedule() }
    function onAccentChanged() { pages.schedule() }
    function onPaperChanged() { pages.schedule() }
    function onSerifChanged() { pages.schedule() }
    function onTextChanged() { pages.schedule() }
    function onRtlChanged() { pages.schedule() }
    function onPlainChanged() { pages.schedule() }
  }

  // ---- A page -----------------------------------------------------------
  component Leaf: Item {
    id: leaf

    property int slot: 0
    readonly property int shown: pages.page + slot
    readonly property bool blank: shown >= pages.pageList.length
    readonly property var bounds: blank ? null : pages.pageList[shown]
    // The room the book's title takes above the text of the first page.
    readonly property int lead: pages.opener && shown === 0 ? pages.openerHeight : 0
    readonly property var selected: pages.selectedVerse > 0 ? pages.spans[pages.selectedVerse] : undefined
    property TextEdit edit: null

    // A long chapter makes a text item draw only the lines its window shows,
    // and one that is then handed a shorter chapter draws nothing at all: it
    // looks for the first line it had drawn, which the new text never
    // reaches. So every setting of a chapter gets a text item of its own.
    function fresh() {
      if (leaf.edit) {
        leaf.edit.visible = false;
        leaf.edit.destroy();
      }
      leaf.edit = sheet.createObject(holder);
      return leaf.edit;
    }

    Component {
      id: sheet

      TextEdit {
        width: parent ? parent.width : 0
        readOnly: true
        activeFocusOnPress: false
        selectByMouse: false
        cursorVisible: false
        textFormat: TextEdit.RichText
        wrapMode: TextEdit.WordWrap
        color: pages.theme.ink
        font.family: pages.theme.text
        font.pixelSize: pages.fontSize
        font.features: pages.figures
      }
    }

    width: pages.leafWidth
    height: pages.pageHeight

    // The book's title, over its first chapter.
    Item {
      visible: leaf.lead > 0 && !leaf.blank
      x: pages.rtl ? 0 : pages.numberColumn
      width: pages.measure
      height: pages.openerHeight

      Caps {
        width: parent.width
        y: Math.round(pages.line * 0.1)
        horizontalAlignment: pages.rtl ? Text.AlignRight : Text.AlignLeft
        text: pages.eyebrow
        color: pages.theme.muted
        font.family: pages.theme.ui
        font.pixelSize: Math.max(Style.font.caption, Math.round(pages.fontSize * 0.6))
      }

      Text {
        width: parent.width
        y: Math.round(pages.line * 0.8)
        textFormat: Text.PlainText
        text: pages.bookTitle
        color: pages.theme.strong
        font.family: pages.theme.text
        font.pixelSize: Math.round(pages.fontSize * (pages.theme.plain ? 1.6 : 1.9))
        font.weight: Font.Medium
        font.letterSpacing: pages.theme.plain ? 0 : -0.2
        horizontalAlignment: pages.rtl ? Text.AlignRight : Text.AlignLeft
        // A long name ("Евангелие от Иоанна") is set smaller, not cut short.
        fontSizeMode: Text.HorizontalFit
        minimumPixelSize: pages.fontSize
        elide: Text.ElideRight
      }

      Rectangle {
        x: pages.rtl ? parent.width - width : 0
        y: Math.round(pages.line * 2.75)
        width: Math.round(pages.fontSize * 2.4)
        height: Math.max(1, Style.spacing.hairline)
        color: pages.theme.accent
        opacity: 0.7
      }
    }

    // The window onto this page's blocks.
    Item {
      x: -pages.washPad
      y: leaf.lead
      width: leaf.width + pages.washPad * 2
      height: leaf.bounds ? leaf.bounds.bottom - leaf.bounds.top : 0
      clip: true
      visible: !leaf.blank

      Item {
        id: holder
        x: pages.washPad
        y: leaf.bounds ? -leaf.bounds.top : 0
        width: leaf.width
        height: leaf.edit ? leaf.edit.contentHeight : 0

        // The verse in hand: a wash behind its row, number and all.
        Rectangle {
          visible: !pages.paragraphs && leaf.selected !== undefined
          x: -pages.washPad
          y: leaf.selected ? pages.tops[leaf.selected[0]] : 0
          width: parent.width + pages.washPad * 2
          height: leaf.selected ? pages.bottoms[leaf.selected[1]] - pages.tops[leaf.selected[0]] : 0
          radius: Style.space(4)
          color: pages.theme.selection
        }
      }
    }

    MouseArea {
      anchors.fill: parent
      enabled: !leaf.blank
      onClicked: function(mouse) {
        var number = pages.verseAt(leaf, mouse.x, mouse.y);
        if (number > 0) pages.verseClicked(number);
      }
      onDoubleClicked: function(mouse) {
        var number = pages.verseAt(leaf, mouse.x, mouse.y);
        if (number > 0) pages.verseDoubleClicked(number);
      }
    }

    Text {
      visible: !leaf.blank
      x: (pages.rtl ? 0 : pages.numberColumn) + Math.round((pages.measure - width) / 2)
      y: parent.height + Math.round((pages.folioRoom - height) / 2) + Style.space(4)
      textFormat: Text.PlainText
      text: (leaf.shown + 1) + " / " + pages.pageCount
      color: pages.theme.faint
      font.family: pages.theme.ui
      font.pixelSize: Style.font.caption
      font.letterSpacing: 0.5
    }
  }

  Item {
    id: spread
    width: pages.leafWidth * pages.columns + pages.fold * (pages.columns - 1)
    height: pages.pageHeight
    // The number column is nearly empty, so the page is centred on its text.
    x: Math.round((pages.width - width - pages.numberColumn * (pages.rtl ? -0.5 : 0.5)) / 2 + pages.slide * (pages.rtl ? -1 : 1))
    y: Math.max(0, Math.round((pages.height - pages.folioRoom - pages.pageHeight) / 2))
    opacity: pages.veil

    Leaf {
      id: leafA
      slot: 0
      x: pages.rtl && pages.columns > 1 ? pages.leafWidth + pages.fold : 0
    }

    Leaf {
      id: leafB
      slot: 1
      visible: pages.columns > 1
      x: pages.rtl ? 0 : pages.leafWidth + pages.fold
    }

    // The fold between the two pages of a spread.
    Rectangle {
      visible: pages.columns > 1
      x: pages.leafWidth + Math.round(pages.fold / 2)
      width: Math.max(1, Style.spacing.hairline)
      height: parent.height
      color: pages.theme.rule
    }
  }

  // The margins either side of the text turn the page.
  component Edge: MouseArea {
    id: edge

    // Which side of the page it is on: -1 the left, 1 the right. In a book
    // read right to left, the left edge is the way forward.
    property int side: 1
    readonly property int direction: pages.rtl ? -side : side
    readonly property bool live: direction < 0
      ? (pages.page > 0 || pages.canGoBack)
      : (pages.page + pages.columns < pages.pageCount || pages.canGoForward)

    width: Math.max(pages.edgeRoom, Math.round((pages.width - spread.width) / 2) - Style.space(12))
    height: pages.height
    hoverEnabled: true
    enabled: live
    cursorShape: Qt.PointingHandCursor
    onClicked: pages.turnRequested(direction)

    Text {
      anchors.verticalCenter: parent.verticalCenter
      anchors.verticalCenterOffset: -Math.round(pages.folioRoom / 2)
      x: edge.side < 0 ? Style.space(14) : parent.width - width - Style.space(14)
      textFormat: Text.PlainText
      text: edge.side < 0 ? "‹" : "›"
      color: edge.containsMouse ? pages.theme.strong : pages.theme.faint
      opacity: edge.live ? (edge.containsMouse ? 1 : 0.55) : 0
      font.family: pages.theme.serif
      font.pixelSize: Math.round(Style.font.display * 1.1)

      Behavior on opacity { NumberAnimation { duration: Style.duration(120) } }
    }
  }

  Edge { side: -1; anchors.left: parent.left }
  Edge { side: 1; anchors.right: parent.right }

  // The wheel turns pages; with Ctrl held it sizes the text, a step a notch.
  // Each keeps its own count of what a touchpad has scrolled so far.
  property real wheelRemainder: 0
  property real zoomRemainder: 0
  // Off while a menu lies over the pages: the wheel is the menu's then.
  property bool wheelEnabled: true
  WheelHandler {
    enabled: pages.wheelEnabled
    acceptedDevices: PointerDevice.Mouse | PointerDevice.TouchPad
    onWheel: function(event) {
      var zooming = (event.modifiers & Qt.ControlModifier) !== 0;
      var result = Util.wheelSteps(zooming ? pages.zoomRemainder : pages.wheelRemainder, event.angleDelta.y);
      pages.zoomRemainder = zooming ? result.remainder : 0;
      pages.wheelRemainder = zooming ? 0 : result.remainder;
      if (result.steps === 0) return;
      if (zooming) pages.zoomRequested(result.steps);
      else pages.turnRequested(result.steps > 0 ? -1 : 1);
    }
  }

  // A pinch on the touchpad: a step for every tenth the fingers spread or
  // close, counted from where the last step was taken.
  PinchHandler {
    id: pinch
    enabled: pages.wheelEnabled
    target: null
    acceptedDevices: PointerDevice.TouchPad | PointerDevice.TouchScreen
    property real taken: 1
    onActiveChanged: taken = 1
    onActiveScaleChanged: {
      if (!active || activeScale <= 0) return;
      var steps = Math.trunc(Math.log(activeScale / taken) / Math.log(1.1));
      if (steps === 0) return;
      taken = taken * Math.pow(1.1, steps);
      pages.zoomRequested(steps);
    }
  }
}
