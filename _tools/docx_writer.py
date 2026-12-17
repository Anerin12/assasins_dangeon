# -*- coding: utf-8 -*-
"""Сборка документа .docx без внешних библиотек.

Формат .docx — это zip-архив с XML внутри. Здесь он собирается напрямую,
поэтому скрипт работает везде, где есть Python, и не требует установки
python-docx. Полученный файл открывается в Word, LibreOffice и Google Docs.

Использование:

    doc = Document()
    doc.title("Заголовок")
    doc.heading("Раздел", level=1)
    doc.paragraph("Текст")
    doc.table([["Столбец", "Значение"], ["ключ", "значение"]])
    doc.image("docs/screenshots/01-menu.png", caption="Рисунок 1 — меню")
    doc.save("Отчет.docx")
"""

import html
from pathlib import Path
from struct import unpack
from zipfile import ZIP_DEFLATED, ZipFile

EMU_PER_CM = 360000
PAGE_WIDTH_CM = 17.0   # A4 с полями 2 см


def escape(text):
    return html.escape(str(text), quote=False)


class Document:
    def __init__(self):
        self.body = []
        self.images = []
        self.image_id = 0

    # --- содержимое ---------------------------------------------------

    def title(self, text):
        self.body.append(
            f'<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr>'
            f'<w:r><w:t xml:space="preserve">{escape(text)}</w:t></w:r></w:p>'
        )

        return self

    def heading(self, text, level=1):
        self.body.append(
            f'<w:p><w:pPr><w:pStyle w:val="Heading{level}"/></w:pPr>'
            f'<w:r><w:t xml:space="preserve">{escape(text)}</w:t></w:r></w:p>'
        )

        return self

    def paragraph(self, text, style=None):
        properties = f'<w:pPr><w:pStyle w:val="{style}"/></w:pPr>' if style else ""

        self.body.append(
            f'<w:p>{properties}'
            f'<w:r><w:t xml:space="preserve">{escape(text)}</w:t></w:r></w:p>'
        )

        return self

    def bullets(self, items):
        for item in items:
            self.body.append(
                '<w:p><w:pPr><w:pStyle w:val="ListParagraph"/>'
                '<w:ind w:left="360"/></w:pPr>'
                f'<w:r><w:t xml:space="preserve">• {escape(item)}</w:t></w:r></w:p>'
            )

        return self

    def table(self, rows, header=True):
        grid = "".join('<w:gridCol w:w="2400"/>' for _ in rows[0])
        parts = [
            '<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/>'
            '<w:tblW w:w="0" w:type="auto"/></w:tblPr>'
            f"<w:tblGrid>{grid}</w:tblGrid>"
        ]

        for index, row in enumerate(rows):
            cells = []

            for value in row:
                bold = "<w:b/>" if header and index == 0 else ""
                cells.append(
                    "<w:tc><w:tcPr/>"
                    f'<w:p><w:r><w:rPr>{bold}</w:rPr>'
                    f'<w:t xml:space="preserve">{escape(value)}</w:t></w:r></w:p>'
                    "</w:tc>"
                )

            parts.append("<w:tr>" + "".join(cells) + "</w:tr>")

        parts.append("</w:tbl>")
        self.body.append("".join(parts))
        # Пустой абзац после таблицы: иначе следующая таблица слипается.
        self.body.append("<w:p/>")

        return self

    def image(self, path, caption=None, max_width_cm=PAGE_WIDTH_CM):
        """Вставляет рисунок, вписывая его в ширину страницы."""
        data = Path(path).read_bytes()
        width_px, height_px = self._png_size(data)
        width_cm = min(max_width_cm, width_px / 96 * 2.54)
        height_cm = height_px / width_px * width_cm

        self.image_id += 1
        rel_id = f"rIdImage{self.image_id}"
        name = f"image{self.image_id}"
        self.images.append((rel_id, name, data))

        cx = int(width_cm * EMU_PER_CM)
        cy = int(height_cm * EMU_PER_CM)

        self.body.append(
            '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing>'
            f'<wp:inline distT="0" distB="0" distL="0" distR="0">'
            f'<wp:extent cx="{cx}" cy="{cy}"/>'
            f'<wp:docPr id="{self.image_id}" name="{name}"/>'
            '<a:graphic><a:graphicData '
            'uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
            "<pic:pic><pic:nvPicPr>"
            f'<pic:cNvPr id="{self.image_id}" name="{name}"/><pic:cNvPicPr/>'
            "</pic:nvPicPr><pic:blipFill>"
            f'<a:blip r:embed="{rel_id}"/>'
            "<a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr>"
            f'<a:xfrm><a:off x="0" y="0"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm>'
            '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'
            "</pic:spPr></pic:pic></a:graphicData></a:graphic>"
            "</wp:inline></w:drawing></w:r></w:p>"
        )

        if caption:
            self.body.append(
                '<w:p><w:pPr><w:pStyle w:val="Caption"/></w:pPr>'
                f'<w:r><w:t xml:space="preserve">{escape(caption)}</w:t></w:r></w:p>'
            )

        return self

    # --- сохранение ---------------------------------------------------

    def save(self, path):
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)

        with ZipFile(path, "w", ZIP_DEFLATED) as archive:
            archive.writestr("[Content_Types].xml", self._content_types())
            archive.writestr("_rels/.rels", self._root_rels())
            archive.writestr("word/document.xml", self._document())
            archive.writestr("word/styles.xml", self._styles())
            archive.writestr("word/_rels/document.xml.rels", self._document_rels())

            for _, name, data in self.images:
                archive.writestr(f"word/media/{name}.png", data)

        return path

    # --- служебное ----------------------------------------------------

    @staticmethod
    def _png_size(data):
        # Ширина и высота лежат в заголовке PNG, байты 16..24.
        return unpack(">II", data[16:24])

    def _document(self):
        namespaces = (
            'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
            'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" '
            'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
            'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"'
        )

        section = (
            "<w:sectPr>"
            '<w:pgSz w:w="11906" w:h="16838"/>'
            '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1701" '
            'w:header="708" w:footer="708" w:gutter="0"/>'
            "</w:sectPr>"
        )

        return (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            f"<w:document {namespaces}><w:body>"
            + "".join(self.body)
            + section
            + "</w:body></w:document>"
        )

    def _content_types(self):
        return (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Default Extension="png" ContentType="image/png"/>'
            '<Override PartName="/word/document.xml" '
            'ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
            '<Override PartName="/word/styles.xml" '
            'ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
            "</Types>"
        )

    @staticmethod
    def _root_rels():
        return (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" '
            'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" '
            'Target="word/document.xml"/>'
            "</Relationships>"
        )

    def _document_rels(self):
        parts = [
            '<Relationship Id="rIdStyles" '
            'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" '
            'Target="styles.xml"/>'
        ]

        for rel_id, name, _ in self.images:
            parts.append(
                f'<Relationship Id="{rel_id}" '
                'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" '
                f'Target="media/{name}.png"/>'
            )

        return (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            + "".join(parts)
            + "</Relationships>"
        )

    @staticmethod
    def _styles():
        def style(style_id, name, size, bold=False, space_before=0, space_after=120,
                  color="000000", italic=False):
            bold_tag = "<w:b/>" if bold else ""
            italic_tag = "<w:i/>" if italic else ""

            return (
                f'<w:style w:type="paragraph" w:styleId="{style_id}">'
                f'<w:name w:val="{name}"/>'
                f'<w:pPr><w:spacing w:before="{space_before}" w:after="{space_after}"/>'
                f'<w:jc w:val="{"center" if style_id == "Title" else "both"}"/></w:pPr>'
                f'<w:rPr>{bold_tag}{italic_tag}'
                f'<w:sz w:val="{size}"/><w:color w:val="{color}"/>'
                f'<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" '
                'w:cs="Times New Roman"/></w:rPr></w:style>'
            )

        styles = [
            style("Normal", "Normal", 28),
            style("Title", "Title", 36, bold=True, space_after=240),
            style("Heading1", "heading 1", 32, bold=True, space_before=240, space_after=120),
            style("Heading2", "heading 2", 30, bold=True, space_before=200, space_after=100),
            style("Caption", "caption", 24, italic=True, space_after=200),
            style("ListParagraph", "List Paragraph", 28)
        ]

        return (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            + "".join(styles)
            + "</w:styles>"
        )
