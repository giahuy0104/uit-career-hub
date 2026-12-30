package vn.edu.uit.careerhub.school;

/** uit.edu.vn could not be reached or answered with something unusable. */
public class SchoolSiteException extends RuntimeException {
    public SchoolSiteException(String message) { super(message); }

    public SchoolSiteException(String message, Throwable cause) { super(message, cause); }
}
