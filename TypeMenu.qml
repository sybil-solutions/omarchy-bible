pragma ComponentBehavior: Bound

import QtQuick
import qs.Commons
import qs.Ui

// How the page is set: text size, colours, and reading layout. It hangs under
// the Aa in the header, as the type sheet does on the website. The keys work
// while it is open (+ − 0, o, m, p, v, r), and ↑ ↓ walk the reading toggles.
Rectangle {
  id: menu

  required property Theme theme
  property int fontSize: 18
  property int smallest: 14
  property int largest: 30
  property int standard: 18
  property bool followTheme: false
  property bool readersMode: false
  property bool paragraphs: false
  property bool verseNumbers: true
  property bool headings: true
  property bool chapterHead: true
  property bool redLetters: false
  property int cursor: -1
  property real maxHeight: 0

  signal stepped(int delta)
  signal resetRequested()
  signal followPicked(bool follow)
  signal toggleReadersMode()
  signal toggleSetting(string key)

  readonly property var rows: [
    { key: "readers", title: "Reader's mode", subtitle: "Paragraphs, no numbers or headings", hint: "m", on: menu.readersMode },
    { key: "paragraphs", title: "Paragraphs", subtitle: "Continuous prose with book indents", hint: "p", on: menu.paragraphs },
    { key: "verseNumbers", title: "Verse numbers", subtitle: "", hint: "v", on: menu.verseNumbers },
    { key: "headings", title: "Section headings", subtitle: "", hint: "", on: menu.headings },
    { key: "chapterHead", title: "Chapter heading", subtitle: "", hint: "", on: menu.chapterHead },
    { key: "redLetters", title: "Words of Christ in red", subtitle: "", hint: "r", on: menu.redLetters }
  ]

  function show() {
    menu.cursor = -1;
    scroller.contentY = 0;
  }
  function move(delta) {
    if (menu.cursor < 0) menu.cursor = delta > 0 ? 0 : menu.rows.length - 1;
    else menu.cursor = (menu.cursor + delta + menu.rows.length) % menu.rows.length;
    menu.ensureCursorVisible();
  }
  function ensureCursorVisible() {
    if (menu.cursor < 0 || scroller.contentHeight <= scroller.height) return;
    var item = readingRepeater.itemAt(menu.cursor);
    if (!item) return;
    var top = column.y + readingRows.y + item.y - Style.space(6);
    var bottom = top + item.height + Style.space(12);
    var maxY = Math.max(0, scroller.contentHeight - scroller.height);
    if (top < scroller.contentY) scroller.contentY = Math.max(0, top);
    else if (bottom > scroller.contentY + scroller.height) scroller.contentY = Math.min(maxY, bottom - scroller.height);
  }
  function activate() {
    if (menu.cursor < 0 || menu.cursor >= menu.rows.length) return false;
    menu.trigger(menu.rows[menu.cursor].key);
    return true;
  }
  function trigger(key) {
    if (key === "readers") menu.toggleReadersMode();
    else menu.toggleSetting(key);
  }

  readonly property real contentTotal: column.implicitHeight + Style.space(24)
  width: Style.space(304)
  height: menu.maxHeight > 0 ? Math.min(menu.maxHeight, menu.contentTotal) : menu.contentTotal
  radius: Style.cornerRadius
  color: theme.raised
  border.width: Math.max(1, Style.spacing.hairline)
  border.color: theme.rule

  // Clicks on the menu itself go no further.
  // The wheel stops here too, so it never turns the page underneath.
  MouseArea {
    anchors.fill: parent
    acceptedButtons: Qt.AllButtons
    onWheel: function(wheel) { wheel.accepted = true }
  }

  // A letter to press: the small A and the large one.
  component Letter: Rectangle {
    id: letter

    property int delta: 1
    readonly property bool live: delta < 0 ? menu.fontSize > menu.smallest : menu.fontSize < menu.largest

    width: Style.space(44)
    height: Style.space(36)
    radius: Style.cornerRadius
    color: letterMouse.pressed && live ? menu.theme.hover : (letterMouse.containsMouse && live ? menu.theme.hover : menu.theme.wash)
    opacity: live ? 1 : 0.4

    Text {
      anchors.centerIn: parent
      textFormat: Text.PlainText
      text: "A"
      color: menu.theme.strong
      font.family: menu.theme.serif
      font.pixelSize: letter.delta < 0 ? Style.font.bodySmall : Style.font.heading + 3
    }

    Text {
      anchors.right: parent.right
      anchors.rightMargin: Style.space(5)
      y: Style.space(2)
      textFormat: Text.PlainText
      text: letter.delta < 0 ? "−" : "+"
      color: menu.theme.muted
      font.family: menu.theme.ui
      font.pixelSize: Style.font.caption
    }

    MouseArea {
      id: letterMouse
      anchors.fill: parent
      hoverEnabled: true
      cursorShape: letter.live ? Qt.PointingHandCursor : Qt.ArrowCursor
      onClicked: if (letter.live) menu.stepped(letter.delta)
    }
  }

  Flickable {
    id: scroller
    anchors.fill: parent
    clip: true
    contentWidth: width
    contentHeight: menu.contentTotal
    boundsBehavior: Flickable.StopAtBounds
    flickableDirection: Flickable.VerticalFlick
    interactive: contentHeight > height

    WheelScroll { flickable: scroller; stepHeight: Style.space(30) }

    onHeightChanged: {
      if (scroller.contentHeight <= scroller.height) scroller.contentY = 0;
      else Qt.callLater(menu.ensureCursorVisible);
    }

    // Where the menu is, when there is more of it than shows.
    Rectangle {
      parent: scroller
      visible: scroller.contentHeight > scroller.height
      anchors.right: parent.right
      anchors.rightMargin: Style.space(3)
      width: Math.max(2, Style.space(2))
      radius: width / 2
      y: Style.space(6) + (scroller.height - Style.space(12)) * scroller.contentY / scroller.contentHeight
      height: (scroller.height - Style.space(12)) * scroller.height / scroller.contentHeight
      color: menu.theme.faint
      opacity: 0.6
    }

    Column {
      id: column
      x: Style.space(14)
      y: Style.space(12)
      width: scroller.width - Style.space(28)
      spacing: Style.space(10)

    Item {
      width: parent.width
      height: Style.space(16)

      Caps {
        anchors.verticalCenter: parent.verticalCenter
        text: "Text size"
        color: menu.theme.muted
        font.family: menu.theme.ui
      }

      Text {
        anchors.right: parent.right
        anchors.verticalCenter: parent.verticalCenter
        visible: menu.fontSize !== menu.standard
        textFormat: Text.PlainText
        text: "Reset"
        color: resetMouse.containsMouse ? menu.theme.strong : menu.theme.accent
        font.family: menu.theme.ui
        font.pixelSize: Style.font.caption

        MouseArea {
          id: resetMouse
          anchors.fill: parent
          anchors.margins: -Style.space(6)
          hoverEnabled: true
          cursorShape: Qt.PointingHandCursor
          onClicked: menu.resetRequested()
        }
      }
    }

    Item {
      width: parent.width
      height: Style.space(36)

      Letter { delta: -1; anchors.left: parent.left }

      Text {
        anchors.centerIn: parent
        textFormat: Text.PlainText
        text: menu.fontSize + " px"
        color: menu.theme.strong
        font.family: menu.theme.ui
        font.pixelSize: Style.font.body
        font.features: ({ "tnum": 1 })
      }

      Letter { delta: 1; anchors.right: parent.right }
    }

    // Where the size sits between the smallest and the largest.
    Item {
      width: parent.width
      height: Style.space(4)

      Rectangle {
        anchors.fill: parent
        radius: height / 2
        color: menu.theme.hover
      }

      Rectangle {
        width: Math.max(parent.height, Math.round(parent.width * (menu.fontSize - menu.smallest) / Math.max(1, menu.largest - menu.smallest)))
        height: parent.height
        radius: height / 2
        color: menu.theme.accent

        Behavior on width { NumberAnimation { duration: Style.duration(100); easing.type: Easing.OutCubic } }
      }
    }

    Item { width: 1; height: Style.space(2) }

    Rectangle { width: parent.width; height: Math.max(1, Style.spacing.hairline); color: menu.theme.rule }

    Caps {
      text: "Colours"
      color: menu.theme.muted
      font.family: menu.theme.ui
    }

    Row {
      spacing: Style.space(6)

      Pill {
        theme: menu.theme
        text: "The Bible's own"
        current: !menu.followTheme
        onClicked: menu.followPicked(false)
      }

      Pill {
        theme: menu.theme
        text: "Omarchy theme"
        current: menu.followTheme
        onClicked: menu.followPicked(true)
      }
    }

    Item { width: 1; height: Style.space(2) }

    Rectangle { width: parent.width; height: Math.max(1, Style.spacing.hairline); color: menu.theme.rule }

    Caps {
      text: "Reading"
      color: menu.theme.muted
      font.family: menu.theme.ui
    }

    Column {
      id: readingRows
      width: parent.width
      spacing: Style.space(2)

      Repeater {
        id: readingRepeater
        model: menu.rows

        Item {
          id: entry

          required property var modelData
          required property int index
          readonly property bool atCursor: index === menu.cursor
          readonly property bool twoLines: modelData.subtitle !== ""

          width: parent.width
          height: Style.space(twoLines ? 42 : 30)

          Rectangle {
            anchors.fill: parent
            anchors.leftMargin: -Style.space(6)
            anchors.rightMargin: -Style.space(6)
            radius: Style.cornerRadius
            color: entry.atCursor || rowMouse.containsMouse ? menu.theme.hover : "transparent"
            border.width: entry.atCursor ? Math.max(1, Style.space(1)) : 0
            border.color: menu.theme.accent
          }

          Column {
            anchors.left: parent.left
            anchors.right: rightControls.left
            anchors.rightMargin: Style.space(10)
            anchors.verticalCenter: parent.verticalCenter
            spacing: Style.space(1)

            Text {
              width: parent.width
              textFormat: Text.PlainText
              text: entry.modelData.title
              color: menu.theme.strong
              font.family: menu.theme.ui
              font.pixelSize: Style.font.bodySmall
              font.weight: entry.modelData.key === "readers" && entry.modelData.on ? Font.DemiBold : Font.Normal
              elide: Text.ElideRight
            }

            Text {
              visible: entry.twoLines
              width: parent.width
              textFormat: Text.PlainText
              text: entry.modelData.subtitle
              color: menu.theme.muted
              font.family: menu.theme.ui
              font.pixelSize: Style.font.caption
              elide: Text.ElideRight
            }
          }

          Row {
            id: rightControls
            anchors.right: parent.right
            anchors.verticalCenter: parent.verticalCenter
            spacing: Style.space(8)

            Text {
              visible: entry.modelData.hint !== ""
              anchors.verticalCenter: parent.verticalCenter
              textFormat: Text.PlainText
              text: entry.modelData.hint
              color: menu.theme.faint
              font.family: menu.theme.ui
              font.pixelSize: Style.font.caption
            }

            Rectangle {
              anchors.verticalCenter: parent.verticalCenter
              width: Style.space(30)
              height: Style.space(17)
              radius: height / 2
              color: entry.modelData.on ? menu.theme.accent : menu.theme.rule

              Behavior on color { ColorAnimation { duration: Style.duration(120) } }

              Rectangle {
                width: parent.height - Style.space(4)
                height: width
                radius: width / 2
                y: Style.space(2)
                x: entry.modelData.on ? parent.width - width - Style.space(2) : Style.space(2)
                color: entry.modelData.on ? menu.theme.paper : menu.theme.strong

                Behavior on x { NumberAnimation { duration: Style.duration(120); easing.type: Easing.OutCubic } }
              }
            }
          }

          MouseArea {
            id: rowMouse
            anchors.fill: parent
            anchors.leftMargin: -Style.space(6)
            anchors.rightMargin: -Style.space(6)
            hoverEnabled: true
            cursorShape: Qt.PointingHandCursor
            onClicked: menu.trigger(entry.modelData.key)
          }
        }
      }
    }

    Text {
      width: parent.width
      wrapMode: Text.WordWrap
      textFormat: Text.PlainText
      text: "Ctrl with the wheel, + or −, or a pinch.\nCtrl 0 resets  ·  o colours  ·  m reader's mode"
      color: menu.theme.faint
      font.family: menu.theme.ui
      font.pixelSize: Style.font.caption
      lineHeight: 1.25
    }
    }
  }
}
