/* Host equivalent of firmware's sorted 16-byte-aligned export tables.
 * Keep the original product macros and objects, including mutable tables.
 * This is a test linker fragment, not a replacement implementation.
 */
SECTIONS
{
  .cm_test_exports : ALIGN(16)
  {
    KEEP(*(SORT_BY_NAME(.cmexport.rodata.var.*)))
    KEEP(*(SORT_BY_NAME(.cmexport.data.var.*)))
  }
}
INSERT AFTER .data;
