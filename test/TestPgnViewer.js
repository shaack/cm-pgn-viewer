/**
 * Author and copyright: Stefan Haack (https://shaack.com)
 * Repository: https://github.com/shaack/cm-pgn-viewer
 * License: MIT, see file 'LICENSE'
 */
import {describe, it, assert} from "teevi/src/teevi.js"
import {PgnViewer, MARKER_TYPE, kingSquare} from "../src/PgnViewer.js"

const assetsUrl = "../node_modules/cm-chessboard/assets/"

function createViewer(pgn, props = {}) {
    const container = document.createElement("div")
    document.getElementById("viewers").appendChild(container)
    return new PgnViewer(container, {pgn, assetsUrl, ...props})
}

/** Longer than the fade-out of a comment bubble. */
function afterFadeOut() {
    return new Promise(resolve => setTimeout(resolve, 400))
}

/** Longer than the fade-out of a comment bubble and the pause after it. */
function afterFadeOutAndPause() {
    return new Promise(resolve => setTimeout(resolve, 1000))
}

function clickSquare(viewer, square) {
    const view = viewer.board.view
    const rect = viewer.elements.board.getBoundingClientRect()
    const point = view.squareToPoint(square)
    viewer.elements.board.dispatchEvent(new MouseEvent("click", {
        bubbles: true,
        clientX: rect.left + point.x + view.squareWidth / 2,
        clientY: rect.top + point.y + view.squareHeight / 2
    }))
}

const PGN = `[White "Haack, Stefan"]
[Black "Maier, Karsten"]
[Event "Test"]
[Date "1989.??.??"]

1. e4 e5 2. Nf3 (2. f4 exf4) 2... Nc6 3. Bb5 *`

describe("PgnViewer", () => {

    it("should navigate along the mainline and into variations", () => {
        const viewer = createViewer(PGN)
        assert.equal(viewer.currentMove, undefined)
        viewer.next()
        viewer.next()
        assert.equal(viewer.currentMove.san, "e5")
        viewer.last()
        assert.equal(viewer.currentMove.san, "Bb5")
        const f4 = viewer.notationRenderer.moves.find(move => move.san === "f4")
        viewer.goToMove(f4, false)
        viewer.next()
        assert.equal(viewer.currentMove.san, "exf4")
        assert.true(viewer.notationRenderer.moveToElement.get(viewer.currentMove).classList.contains("active"))
        viewer.previous()
        viewer.previous()
        assert.equal(viewer.currentMove.san, "e5") // back to the move before the branch
        viewer.first()
        assert.equal(viewer.currentMove, undefined)
        viewer.destroy()
    })

    it("should jump to a move on click and update the controls", () => {
        const viewer = createViewer(PGN)
        const controls = viewer.elements.controls
        assert.true(controls.querySelector("[data-action=previous]").disabled)
        const moveElement = Array.from(viewer.elements.notation.querySelectorAll(".move"))
            .find(element => element.textContent.includes("c6"))
        moveElement.click()
        assert.equal(viewer.currentMove.san, "Nc6")
        assert.false(controls.querySelector("[data-action=previous]").disabled)
        controls.querySelector("[data-action=last]").click()
        assert.true(controls.querySelector("[data-action=next]").disabled)
        viewer.destroy()
    })

    it("should render the headers and a badge for Chess960", () => {
        const viewer = createViewer(PGN)
        assert.equal(viewer.elements.headers.querySelector(".players").textContent, "Haack, Stefan – Maier, Karsten")
        assert.equal(viewer.elements.headers.querySelector(".meta").textContent, "Test | 1989")
        viewer.destroy()
        const chess960 = createViewer(`[SetUp "1"]\n[FEN "rkrbbnnq/pppppppp/8/8/8/8/PPPPPPPP/RKRBBNNQ w KQkq - 0 1"]\n\n1. g3 *`,
            {language: "de"})
        assert.equal(chess960.elements.headers.querySelector(".badge").textContent, "Schach960")
        chess960.destroy()
    })

    it("should show an error and not throw for a broken PGN", () => {
        const viewer = createViewer(`1. e4 e5 2. Nf6 *`, {language: "de"})
        assert.equal(viewer.context.querySelector(".pgn-viewer-error .message").textContent, "Ungültiger Zug: Nf6")
        viewer.next()
        viewer.last()
        viewer.play()
        viewer.flip()
        viewer.destroy()
    })

    it("should start at initialPly and announce moves", () => {
        const viewer = createViewer(PGN, {initialPly: 3})
        assert.equal(viewer.currentMove.san, "Nf3")
        viewer.next()
        assert.equal(viewer.elements.live.textContent, "2. Black: knight c6")
        viewer.destroy()
    })

    it("should frame assessed moves in the colour of their assessment", () => {
        const viewer = createViewer(`1. e4 e5 $2 2. Nf3 $4 Nc6 $3 *`, {language: "de"})
        const frames = () => JSON.stringify(viewer.board.getMarkers()
            .filter(marker => marker.type.slice === "markerFrame")
            .map(marker => marker.square + ":" + marker.type.class))
        viewer.next()
        assert.equal(frames(), JSON.stringify(["e2:marker-frame", "e4:marker-frame"]))
        viewer.next()
        assert.equal(frames(), JSON.stringify(["e7:marker-pgn-mistake", "e5:marker-pgn-mistake"]))
        viewer.next()
        assert.equal(frames(), JSON.stringify(["g1:marker-pgn-blunder", "f3:marker-pgn-blunder"]))
        assert.equal(viewer.elements.live.textContent, "2. Weiß: Springer f3, grober Fehler")
        viewer.next()
        assert.equal(frames(), JSON.stringify(["b8:marker-pgn-brilliant", "c6:marker-pgn-brilliant"]))
        viewer.first()
        assert.equal(frames(), "[]")
        // the same colours for the symbols in the notation
        assert.equal(viewer.elements.notation.querySelectorAll(".nag-mistake, .nag-blunder, .nag-brilliant").length, 3)
        viewer.destroy()
        const plain = createViewer(`1. e4 $1 *`, {qualityMarkers: false})
        plain.next()
        assert.equal(plain.board.getMarkers(MARKER_TYPE.frame).length, 2)
        plain.destroy()
    })

    it("should mark the target of a capture with the capture marker", () => {
        const viewer = createViewer(`1. e4 d5 2. exd5 $2 Qxd5 3. a4 e5 4. a5 b5 5. axb6 *`)
        const markers = () => JSON.stringify(viewer.board.getMarkers().map(marker => marker.square + ":" + marker.type.class))
        viewer.goToMove(viewer.history[2], false) // exd5?
        assert.equal(markers(), JSON.stringify(["e4:marker-pgn-mistake", "d5:marker-pgn-mistake marker-pgn-capture"]))
        viewer.next() // Qxd5
        assert.equal(markers(), JSON.stringify(["d8:marker-frame", "d5:marker-bevel"]))
        viewer.next() // a4, no capture
        assert.equal(markers(), JSON.stringify(["a2:marker-frame", "a4:marker-frame"]))
        viewer.last() // axb6 en passant
        assert.equal(markers(), JSON.stringify(["a5:marker-frame", "b6:marker-bevel"]))
        viewer.destroy()
        const frames = createViewer(`1. e4 d5 2. exd5 *`, {captureMarker: null})
        frames.last()
        assert.equal(JSON.stringify(frames.board.getMarkers().map(marker => marker.square + ":" + marker.type.class)),
            JSON.stringify(["e4:marker-frame", "d5:marker-frame"]))
        frames.destroy()
    })

    it("should show the captured pieces and the advantage below the board", () => {
        const viewer = createViewer(`1. e4 d5 2. exd5 Qxd5 3. Nc3 Qxg2 *`)
        const material = viewer.elements.material
        assert.equal(material.textContent, "")
        viewer.goToMove(viewer.history[2], false) // exd5
        assert.equal(material.querySelectorAll(".material-pieces.black svg.solid").length, 1)
        assert.equal(material.querySelector(".material-advantage").textContent, "+1")
        viewer.last() // Qxg2, Black is a pawn ahead
        assert.equal(material.querySelectorAll(".material-pieces.white svg.solid").length, 2)
        assert.equal(material.querySelectorAll(".material-advantage").length, 1)
        assert.equal(material.querySelector(".material-pieces.white").parentElement.querySelector(".material-advantage").textContent, "+1")
        viewer.destroy()
        const hidden = createViewer(PGN, {showMaterial: false})
        assert.equal(hidden.elements.material, undefined)
        hidden.destroy()
    })

    it("should mark the king in check", () => {
        const viewer = createViewer(`1. e4 f5 2. Qh5+ g6 *`)
        const marked = () => JSON.stringify(viewer.board.getMarkers(MARKER_TYPE.circleDanger).map(marker => marker.square))
        viewer.next()
        viewer.next()
        assert.equal(marked(), "[]")
        viewer.next()
        assert.equal(marked(), JSON.stringify(["e8"]))
        viewer.next()
        assert.equal(marked(), "[]")
        viewer.destroy()
        assert.equal(kingSquare("rnbqkbnr/ppppp2p/6p1/5p1Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2"), "e8")
        assert.equal(kingSquare("8/8/8/8/8/8/8/6K1 w - - 0 1"), "g1")
    })

    it("should mark the last move with the lastMoveMarker", () => {
        const viewer = createViewer(PGN)
        viewer.next()
        const squares = (type) => JSON.stringify(viewer.board.getMarkers(type).map(marker => marker.square).sort())
        assert.equal(squares(MARKER_TYPE.frame), JSON.stringify(["e2", "e4"]))
        viewer.next()
        assert.equal(squares(MARKER_TYPE.frame), JSON.stringify(["e5", "e7"]))
        viewer.first()
        assert.equal(viewer.board.getMarkers(MARKER_TYPE.frame).length, 0)
        viewer.destroy()
        const square = createViewer(PGN, {lastMoveMarker: MARKER_TYPE.square})
        square.next()
        assert.equal(square.board.getMarkers(MARKER_TYPE.square).length, 2)
        assert.equal(square.board.getMarkers(MARKER_TYPE.frame).length, 0)
        square.destroy()
        const none = createViewer(PGN, {lastMoveMarker: null})
        none.next()
        assert.equal(none.board.getMarkers().length, 0)
        none.destroy()
    })

    it("should show the PGN highlighted in a modal dialog", () => {
        const viewer = createViewer(PGN, {language: "de"})
        const dialog = viewer.elements.dialog
        assert.false(dialog.open)
        viewer.elements.source.querySelector("[data-action=showPgn]").click()
        assert.true(dialog.open)
        assert.equal(dialog.querySelector(".pgn-tag-name").textContent, "White")
        assert.true(dialog.querySelectorAll(".pgn-move").length > 0)
        dialog.querySelector("[data-action=closePgn]").click()
        assert.false(dialog.open)
        viewer.destroy()
    })

    it("should show the comment of a move as bubble on the board", () => {
        const viewer = createViewer(`1. e4 {Best by test [%clk 0:05:00]} e5 2. Nf3 *`)
        viewer.next()
        assert.false(viewer.bubble.element.hidden) // on by default
        assert.false(viewer.bubble.collapsed) // and big
        assert.equal(viewer.bubble.text.textContent, "e4 Best by test")
        viewer.next()
        assert.true(viewer.bubble.element.hidden) // e5 has no comment
        viewer.previous()
        assert.false(viewer.bubble.element.hidden)
        viewer.setCommentBubbles(false)
        assert.true(viewer.bubble.element.hidden)
        viewer.destroy()
        const off = createViewer(`1. e4 {Best} *`, {initialPly: 1, commentBubbles: false})
        assert.equal(off.bubble, undefined)
        off.destroy()
    })

    it("should show the move in the bubble, with the comments before and after it", () => {
        const viewer = createViewer(`1. e4 e5 ({Black could simply play} 1... c5 {the Sicilian}) 2. Nf3 *`)
        const c5 = viewer.notationRenderer.moves.find(move => move.san === "c5")
        viewer.goToMove(c5, false)
        assert.equal(viewer.bubble.text.textContent, "Black could simply play c5 the Sicilian")
        assert.true(!!viewer.bubble.text.querySelector(".move.black .move-body"))
        viewer.first()
        assert.equal(viewer.bubble.text.textContent, "Start →") // only the button in the start position
        viewer.destroy()
        // a comment starting with a comma follows the move and its assessment directly
        const comma = createViewer(`1. e4 $1 {, the best move} *`, {initialPly: 1})
        assert.equal(comma.bubble.text.textContent, "e4!, the best move")
        comma.destroy()
    })

    it("should show the comment of the game in the start position", async () => {
        const viewer = createViewer(`{A famous game.} 1. e4 {Best} e5 *`)
        assert.false(viewer.bubble.element.hidden)
        assert.true(viewer.bubble.element.classList.contains("intro"))
        assert.equal(viewer.bubble.text.textContent, "A famous game.Start →")
        viewer.next()
        assert.false(viewer.bubble.element.classList.contains("intro"))
        assert.equal(viewer.bubble.text.textContent, "e4 Best")
        viewer.next()
        assert.true(viewer.bubble.element.hidden)
        viewer.first()
        assert.equal(viewer.bubble.text.textContent, "A famous game.Start →")
        viewer.play()
        assert.true(viewer.bubble.element.classList.contains("fade-out"))
        await afterFadeOut()
        assert.true(viewer.bubble.element.hidden) // read, the intro goes until the first move
        viewer.stop()
        assert.equal(viewer.bubble.text.textContent, "A famous game.Start →") // back again
        viewer.destroy()
    })

    it("should start playing with the Start button in the start position, also without a comment", async () => {
        const viewer = createViewer(`1. e4 {Best} *`, {bubbleExpanded: false, autoplayInterval: 100000})
        assert.false(viewer.bubble.element.hidden)
        assert.false(viewer.bubble.collapsed) // only the button, always big
        viewer.bubble.element.querySelector(".pgn-viewer-bubble-action").click()
        assert.true(viewer.playing)
        assert.equal(viewer.autoplayTimer, undefined) // the first move only when the intro is gone
        await afterFadeOut()
        assert.true(viewer.bubble.element.hidden) // no empty box left without a comment
        assert.equal(viewer.currentMove, undefined) // a pause before the first move
        assert.equal(viewer.bubble.element.querySelector(".pgn-viewer-bubble-action"), null)
        viewer.stop()
        assert.equal(viewer.bubble.text.textContent, "Start →") // back again
        await afterFadeOutAndPause()
        assert.equal(viewer.currentMove, undefined) // stopped in the pause, no move
        viewer.bubble.element.querySelector(".pgn-viewer-bubble-action").click()
        await afterFadeOutAndPause()
        assert.equal(viewer.currentMove.san, "e4") // the first move after the pause
        viewer.destroy()
        const empty = createViewer(`[Event "No moves"]\n\n*`)
        assert.equal(empty.bubble, undefined) // nothing to play, no Start
        empty.destroy()
    })

    it("should open or close the bubble on a click only for the current move", () => {
        const viewer = createViewer(`1. e4 {Best} e5 {Also good} 2. Nf3 {Develops} *`, {initialPly: 1})
        const bubble = viewer.bubble
        assert.false(bubble.collapsed) // big by default
        bubble.element.click()
        assert.true(bubble.collapsed) // a click on the text closes it
        bubble.element.click()
        assert.false(bubble.collapsed)
        clickSquare(viewer, "e4")
        assert.true(bubble.collapsed) // a click on the piece as well
        viewer.next()
        assert.false(bubble.collapsed) // only for that move
        assert.equal(bubble.square, "e5")
        viewer.destroy()
    })

    it("should halt playing at an open bubble until continue is clicked", async () => {
        const viewer = createViewer(`1. e4 {Best by test} e5 2. Nf3 *`, {autoplayInterval: 100000})
        viewer.play()
        clearTimeout(viewer.autoplayTimer) // the steps by hand, not by the timer
        viewer._autoplayStep()
        assert.equal(viewer.currentMove.san, "e4")
        assert.false(viewer.playing) // paused at the comment, the play button shows play
        assert.equal(viewer.autoplayTimer, undefined)
        const play = viewer.elements.controls.querySelector(`[data-action="play"]`)
        assert.equal(play.title, "Play")
        const button = viewer.bubble.element.querySelector(".pgn-viewer-bubble-action")
        assert.equal(button.textContent, "continue →")
        button.click()
        assert.equal(viewer.currentMove.san, "e4") // the bubble fades out first
        await afterFadeOut()
        assert.equal(viewer.currentMove.san, "e4") // then a pause
        await afterFadeOutAndPause()
        assert.equal(viewer.currentMove.san, "e5")
        assert.true(viewer.playing)
        assert.false(viewer.bubble.collapsed) // the click did not toggle the bubble
        assert.true(viewer.autoplayTimer !== undefined) // no comment, playing on
        viewer.stop()
        assert.false(viewer.playing)
        // the play button goes on like "continue"
        const second = createViewer(`1. e4 {Best by test} e5 2. Nf3 *`, {autoplayInterval: 100000})
        second.play()
        clearTimeout(second.autoplayTimer)
        second._autoplayStep()
        second.elements.controls.querySelector(`[data-action="play"]`).click()
        await afterFadeOutAndPause()
        assert.equal(second.currentMove.san, "e5")
        assert.true(second.playing)
        second.destroy()
        // stopping while the bubble fades out: no move, the bubble stays
        const third = createViewer(`1. e4 {Best by test} e5 2. Nf3 *`, {autoplayInterval: 100000})
        third.play()
        clearTimeout(third.autoplayTimer)
        third._autoplayStep()
        third.play()
        third.stop()
        await afterFadeOut()
        assert.equal(third.currentMove.san, "e4")
        assert.false(third.bubble.element.hidden)
        assert.false(third.bubble.element.classList.contains("fade-out"))
        third.destroy()
    })

    it("should switch between big and small bubbles with the button next to Show PGN", () => {
        const viewer = createViewer(`1. e4 {Best} e5 {Also good} 2. Nf3 {Develops} *`, {initialPly: 1})
        const toggle = viewer.context.querySelector("[data-action=toggleBubbles]")
        assert.equal(toggle.getAttribute("aria-pressed"), "true")
        toggle.click()
        assert.equal(toggle.getAttribute("aria-pressed"), "false")
        assert.true(viewer.bubble.collapsed)
        clickSquare(viewer, "e4")
        assert.false(viewer.bubble.collapsed) // opened for this move
        viewer.next()
        assert.true(viewer.bubble.collapsed) // small again on the next move
        viewer.destroy()
        const small = createViewer(`1. e4 {Best} *`, {initialPly: 1, bubbleExpanded: false})
        assert.true(small.bubble.collapsed)
        assert.equal(small.context.querySelector("[data-action=toggleBubbles]").getAttribute("aria-pressed"), "false")
        small.destroy()
        const none = createViewer(`1. e4 {Best} *`, {commentBubbles: false})
        assert.equal(none.context.querySelector("[data-action=toggleBubbles]"), null)
        none.destroy()
    })

    it("should place the bubble where it hides the fewest pieces", () => {
        // the queen goes to d5, above it three full ranks, below it empty squares
        const crowdedAbove = createViewer(`[SetUp "1"]
[FEN "rnbqkbnr/pppppppp/pppppppp/8/8/8/8/3QK3 w kq - 0 1"]

1. Qd5 {Into the middle} *`, {initialPly: 1, bubbleExpanded: true})
        assert.true(crowdedAbove.bubble.element.classList.contains("below"))
        crowdedAbove.destroy()
        // free squares above, pawns below: the bubble stays above
        const freeAbove = createViewer(`[SetUp "1"]
[FEN "4k3/8/8/8/3Q4/PPPPPPPP/PPPPPPPP/4K3 w - - 0 1"]

1. Qd5 {Into the middle} *`, {initialPly: 1, bubbleExpanded: true})
        assert.false(freeAbove.bubble.element.classList.contains("below"))
        freeAbove.destroy()
    })

    it("should force the colour scheme with colorScheme", () => {
        const dark = createViewer(PGN, {colorScheme: "dark"})
        assert.true(dark.context.classList.contains("pgn-viewer-dark"))
        assert.equal(getComputedStyle(dark.context).getPropertyValue("--pgn-viewer-comment-color").trim(), "#8ab8dc")
        dark.destroy()
        const light = createViewer(PGN, {colorScheme: "light"})
        assert.equal(getComputedStyle(light.context).getPropertyValue("--pgn-viewer-comment-color").trim(), "#2f6690")
        light.destroy()
    })

    it("should show the expand button only with onExpand and call it", () => {
        const plain = createViewer(PGN)
        assert.equal(plain.context.querySelector("[data-action=expand]"), null)
        plain.destroy()
        let expanded
        const viewer = createViewer(PGN, {onExpand: (v) => expanded = v})
        viewer.context.querySelector("[data-action=expand]").click()
        assert.equal(expanded, viewer)
        viewer.destroy()
    })

    it("should load another game with setPgn, without doubled listeners", () => {
        const viewer = createViewer(PGN)
        viewer.setPgn(`1. d4 d5 2. c4 *`, 1)
        assert.equal(viewer.currentMove.san, "d4")
        viewer.elements.controls.querySelector("[data-action=next]").click()
        assert.equal(viewer.currentMove.san, "d5") // one step, not two
        viewer.setPgn(`1. e4 e5 2. Nf6 *`) // broken
        assert.true(!!viewer.context.querySelector(".pgn-viewer-error"))
        viewer.next() // no board, no exception
        viewer.setPgn(`1. e4 *`)
        assert.equal(viewer.history.length, 1)
        viewer.destroy()
    })

    it("should edit the PGN in the dialog with pgnEditable", () => {
        let changed
        const viewer = createViewer(`1. e4 *`, {pgnEditable: true, onPgnChange: (pgn) => changed = pgn})
        assert.equal(viewer.context.querySelector("[data-action=showPgn]").textContent, "PGN source")
        viewer.showPgn()
        const editor = viewer.elements.dialog.querySelector(".pgn-viewer-pgn-editor")
        assert.equal(editor.value, "1. e4 *")
        editor.value = "1. d4 d5 *"
        viewer.elements.dialog.querySelector("[data-action=applyPgn]").click()
        assert.equal(changed, "1. d4 d5 *")
        assert.equal(viewer.history.length, 2)
        assert.false(viewer.elements.dialog.open)
        // a broken PGN can be fixed from the error view
        viewer.setPgn(`1. e4 e5 2. Nf6 *`)
        viewer.context.querySelector("[data-action=showPgn]").click()
        viewer.elements.dialog.querySelector(".pgn-viewer-pgn-editor").value = "1. e4 e5 2. Nf3 *"
        viewer.elements.dialog.querySelector("[data-action=applyPgn]").click()
        assert.equal(viewer.history.length, 3)
        viewer.destroy()
        const readOnly = createViewer(`1. e4 *`)
        assert.equal(readOnly.context.querySelector(".pgn-viewer-pgn-editor"), null)
        assert.equal(readOnly.context.querySelector("[data-action=showPgn]").textContent, "Show PGN")
        readOnly.destroy()
    })

    it("should replace elements with viewers in initFrom", () => {
        const holder = document.createElement("div")
        holder.innerHTML = `<pgn>[White "A"]<br />[Black "B"]<br /><br />1. e4 e5 *</pgn><pgn>1. d4 *</pgn>`
        document.getElementById("viewers").appendChild(holder)
        const viewers = PgnViewer.initFrom(holder.querySelectorAll("pgn"), {assetsUrl})
        assert.equal(viewers.length, 2)
        assert.equal(holder.querySelectorAll("pgn").length, 0)
        assert.equal(viewers[0].history.length, 2)
        viewers.forEach(viewer => viewer.destroy())
        holder.remove()
    })
})
