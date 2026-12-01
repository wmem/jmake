ENTRY(Reset_Handler)
MEMORY { FLASH (rx) : ORIGIN = 0x08004000, LENGTH = 64K
         RAM (rw) : ORIGIN = 0x20000000, LENGTH = 8K }
/* Keep ELF/file headers out of physical download segments before the APP. */
PHDRS { text PT_LOAD FLAGS(5); data PT_LOAD FLAGS(6); }
SECTIONS {
    .vectors ORIGIN(FLASH) : { KEEP(*(.vectors)) } > FLASH :text
    .run_header (ORIGIN(FLASH) + 1024) : { KEEP(*(.run_header)) } > FLASH :text
    .text (ORIGIN(FLASH) + 1152) : { *(.text*) *(.rodata*) } > FLASH :text
    .data : { *(.data*) } > RAM AT > FLASH :data
    .bss (NOLOAD) : { *(.bss*) *(COMMON) } > RAM :data
    /DISCARD/ : { *(.comment) *(.ARM.exidx*) *(.ARM.extab*) }
}
