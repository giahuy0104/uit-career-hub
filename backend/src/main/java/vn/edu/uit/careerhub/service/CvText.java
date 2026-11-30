package vn.edu.uit.careerhub.service;

import java.io.IOException;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;

/** Text layer of a PDF, read in memory on the server. Only the first pages; a CV longer than that is unusual. */
final class CvText {
    static final int MAX_PAGES = 10;
    static final int MAX_CHARS = 50_000;

    private CvText() {}

    /** @throws IOException when the bytes are not a readable PDF (damaged, encrypted with a password) */
    static String extract(byte[] pdf) throws IOException {
        try (PDDocument document = Loader.loadPDF(pdf)) {
            PDFTextStripper stripper = new PDFTextStripper();
            stripper.setStartPage(1);
            stripper.setEndPage(Math.min(MAX_PAGES, document.getNumberOfPages()));
            String text = stripper.getText(document);
            return text.length() > MAX_CHARS ? text.substring(0, MAX_CHARS) : text;
        }
    }
}
