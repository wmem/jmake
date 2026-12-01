/**
 * \file cm_flash.h
 *
 * \brief Flash interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_FLASH_H_
#define __CM_FLASH_H_

#include "cm_bitops.h"
#include "cm_obj.h"

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/** \brief CAN read with map */
#define CM_FLASH_FLAG_MAP CM_BIT(0)
/** \brief Partition permits reads only; all erase/write APIs reject it. */
#define CM_FLASH_FLAG_READONLY CM_BIT(1)

/** \brief Flash device interface */
typedef struct cm_flash_ops {
    int (*pfn_read)(void* p_arg, uint32_t addr, void* buf, uint32_t size);
    int (*pfn_erase)(void* p_arg, uint32_t addr, uint32_t size);
    int (*pfn_write)(void*       p_arg,
                     uint32_t    addr,
                     const void* buf,
                     uint32_t    size);
} cm_flash_ops_t;

/** \brief Flash part info */
typedef struct cm_flash_part_info {
    const char* name;
    uint32_t    size;
    uint32_t    flags;
} cm_flash_part_info_t;

/** \brief Flash part */
typedef struct cm_flash_part {
    const char*          name;
    struct cm_flash_dev* p_flash;
    size_t               addr;
    uint32_t             size;
    uint32_t             flags;
} cm_flash_part_t;

/** \brief Flash device info */
typedef struct cm_flash_dev_info {
    const char*                 name;
    cm_flash_part_t*            p_part;
    const cm_flash_part_info_t* p_part_info;
    uint8_t                     part_num;
} cm_flash_dev_info_t;

/** \brief Define Flash info */
#define CM_FLASH_INFO(name, part_info) \
    static cm_flash_part_t    __part_mem[CM_ARRAY_COUNT(part_info)]; \
    const cm_flash_dev_info_t g_flash_info_##name = \
        {#name, __part_mem, part_info, CM_ARRAY_COUNT(part_info)};

/** \brief Flash device */
typedef struct cm_flash_dev {
    cm_obj_t                   obj;
    uint32_t                   addr_off;
    uint32_t                   flash_size;
    uint32_t                   erase_size;
    const cm_flash_ops_t*      p_ops;
    void*                      p_arg;
    const cm_flash_dev_info_t* p_info;
} cm_flash_dev_t;

/**
 * \brief Register flash device
 * \param[in] p_flash    : Pointer to flash device memory
 * \param[in] p_info     : Pointer to flash device info memory
 * \param[in] addr_off   : Flash Start offset
 * \param[in] flash_size : Flash size
 * \param[in] erase_size : Flash erase size
 * \param[in] p_ops      : Device interface
 * \param[in] p_arg      : Interface arg
 * \return 0 Register OK
 */
int cm_flash_register(cm_flash_dev_t*            p_flash,
                      const cm_flash_dev_info_t* p_info,
                      uint32_t                   addr_off,
                      uint32_t                   flash_size,
                      uint32_t                   erase_size,
                      const cm_flash_ops_t*      p_ops,
                      void*                      p_arg);

/**
 * \brief Look for flash part
 * \param[in] name : Flash part name
 * \return Pointer to flash part
 */
cm_flash_part_t* cm_flash_part_find(const char* name);

/**
 * \brief Get the flash part erase size
 * \param[in] p_part : Pointer to flash part
 * \return erase size
 */
uint32_t cm_flash_part_erase_size(cm_flash_part_t* p_part);

/**
 * \brief Get the flash part size
 * \param[in] p_part : Pointer to flash part
 * \return flash part size
 */
uint32_t cm_flash_part_size(cm_flash_part_t* p_part);

/**
 * \brief Read data from flash part
 * \param[in] p_part : Pointer to flash part
 * \param[in] addr   : data address, start with 0
 * \param[in] buf    : Buffer storage for read
 * \param[in] size   : buffer size
 * \return >= 0 size of read
 * \return < 0  error
 */
int cm_flash_read(cm_flash_part_t* p_part,
                  uint32_t         addr,
                  void*            buf,
                  uint32_t         size);

/**
 * \brief Erase flash data
 * \param[in] p_part : Pointer to flash part
 * \param[in] addr   : data address, start with 0
 * \param[in] size   : erase size
 * \return = 0 Erase OK
 * \return < 0 Erase Error
 */
int cm_flash_erase(cm_flash_part_t* p_part, uint32_t addr, uint32_t size);

/**
 * \brief Write data to flash
 * \param[in] p_part : Pointer to flash part
 * \param[in] addr   : data address, start with 0
 * \param[in] buf    : Buffer data
 * \param[in] size   : buffer size
 * \return >= 0 size if write
 * \return < 0  write error
 */
int cm_flash_write(cm_flash_part_t* p_part,
                   uint32_t         addr,
                   const void*      buf,
                   uint32_t         size);

/**
 * \brief if address is align erase, erase and write
 * \param[in] p_part : Pointer to flash part
 * \param[in] addr   : data address, start with 0
 * \param[in] buf    : Buffer data
 * \param[in] size   : buffer size
 * \return >= 0 size if write
 * \return < 0  write error
 */
int cm_flash_erase_write(cm_flash_part_t* p_part,
                         uint32_t         addr,
                         const void*      buf,
                         uint32_t         size);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_FLASH_H_
