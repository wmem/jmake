ENTRY(Reset_Handler)
MEMORY { FLASH (rx) : ORIGIN = 0x08004000, LENGTH = 64K
         RAM (rw) : ORIGIN = 0x20000000, LENGTH = 8K }
SECTIONS {
    .vectors ORIGIN(FLASH) : { KEEP(*(.vectors)) } > FLASH
    .run_header (ORIGIN(FLASH) + 1024) : { KEEP(*(.run_header)) } > FLASH
    .text (ORIGIN(FLASH) + 1152) : { *(.text*) *(.rodata*) } > FLASH
    .data : { *(.data*) } > RAM AT > FLASH
    .bss (NOLOAD) : { *(.bss*) *(COMMON) } > RAM
    /DISCARD/ : { *(.comment) *(.ARM.exidx*) *(.ARM.extab*) }
}
