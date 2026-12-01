/**
 * \file cm_blk.h
 *
 * \brief Block device interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-05-04 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_BLK_H_
#define __CM_BLK_H_

#include "cm_obj.h"
#include "cm_compiler.h"

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/** \brief Block device interface */
typedef struct cm_blk_ops {
    int (*pfn_read)(void* p_arg, uint32_t sector, uint32_t count, void* buf);
    int (*pfn_erase)(void* p_arg, uint32_t sector, uint32_t count);
    int (*pfn_write)(void*       p_arg,
                     uint32_t    sector,
                     uint32_t    count,
                     const void* buf);
} cm_blk_ops_t;

/** \brief Block device device */
typedef struct cm_blk_dev {
    cm_obj_t            obj;
    uint32_t            sector_count;
    uint32_t            sector_size;
    const cm_blk_ops_t* p_ops;
    void*               p_arg;
} cm_blk_dev_t;

/**
 * \brief Register block device
 * \param[in] p_blk        : Pointer to block device memory
 * \param[in] name         : Block device name
 * \param[in] sector_count : Block device sector count
 * \param[in] sector_size  : Block device sector size
 * \param[in] p_ops        : Device interface
 * \param[in] p_arg        : Interface arg
 * \return 0 Register OK
 */
int cm_blk_register(cm_blk_dev_t*       p_blk,
                    const char*         name,
                    uint32_t            sector_count,
                    uint32_t            sector_size,
                    const cm_blk_ops_t* p_ops,
                    void*               p_arg);

/**
 * \brief find a block device by name
 * \param[in] name : Block device name
 * \return Pointer to block device
 */
cm_blk_dev_t* cm_blk_device_find(const char* name);

/**
 * \brief Get the block device sector count
 * \param[in] p_blk : Pointer to block device memory
 * \return sector count
 */
cm_static_inline uint32_t cm_blk_sector_count(cm_blk_dev_t* p_blk)
{
    return p_blk->sector_count;
}

/**
 * \brief Get the block device sector size
 * \param[in] p_blk : Pointer to block device memory
 * \return sector size
 */
cm_static_inline uint32_t cm_blk_sector_size(cm_blk_dev_t* p_blk)
{
    return p_blk->sector_size;
}

/**
 * \brief Read data from block device
 * \param[in] p_blk  : Pointer to block device
 * \param[in] sector : Sector start
 * \param[in] count  : Sector count
 * \param[in] buf    : Pointer to buffer to save data
 * \return >= 0 sector count of read
 * \return < 0  error
 */
cm_static_inline int
cm_blk_read(cm_blk_dev_t* p_blk, uint32_t sector, uint32_t count, void* buf)
{
    if (sector > p_blk->sector_count || count > p_blk->sector_count - sector) {
        return -1;
    }
    if (p_blk->p_ops->pfn_read) {
        return p_blk->p_ops->pfn_read(p_blk->p_arg, sector, count, buf);
    }
    return -2;
}

/**
 * \brief Erase block device sector
 * \param[in] p_blk  : Pointer to block device
 * \param[in] sector : Sector start
 * \param[in] count  : Sector count
 * \return = 0 Erase OK
 * \return < 0 Erase Error
 */
cm_static_inline int
cm_blk_erase(cm_blk_dev_t* p_blk, uint32_t sector, uint32_t count)
{
    if (sector > p_blk->sector_count || count > p_blk->sector_count - sector) {
        return -1;
    }
    if (p_blk->p_ops->pfn_erase) {
        return p_blk->p_ops->pfn_erase(p_blk->p_arg, sector, count);
    }
    return -2;
}

/**
 * \brief Write data to block device
 * \param[in] p_blk  : Pointer to block device
 * \param[in] sector : Sector start
 * \param[in] count  : Sector count
 * \param[in] buf    : Pointer to buffer to save data
 * \return >= 0 sector count if write ok
 * \return < 0  write error
 */
cm_static_inline int cm_blk_write(cm_blk_dev_t* p_blk,
                                  uint32_t      sector,
                                  uint32_t      count,
                                  const void*   buf)
{
    if (sector > p_blk->sector_count || count > p_blk->sector_count - sector) {
        return -1;
    }
    if (p_blk->p_ops->pfn_write) {
        return p_blk->p_ops->pfn_write(p_blk->p_arg, sector, count, buf);
    }
    return -2;
}

/**
 * \brief Erase and write data to block device
 * \param[in] p_blk  : Pointer to block device
 * \param[in] sector : Sector start
 * \param[in] count  : Sector count
 * \param[in] buf    : Pointer to buffer to save data
 * \return >= 0 sector count if write ok
 * \return < 0  write error
 */
cm_static_inline int cm_blk_erase_write(cm_blk_dev_t* p_blk,
                                        uint32_t      sector,
                                        uint32_t      count,
                                        const void*   buf)
{
    if (sector > p_blk->sector_count || count > p_blk->sector_count - sector) {
        return -1;
    }
    if (p_blk->p_ops->pfn_erase) {
        if (p_blk->p_ops->pfn_erase(p_blk->p_arg, sector, count) != 0) {
            return -2;
        }
    }
    if (p_blk->p_ops->pfn_write) {
        return p_blk->p_ops->pfn_write(p_blk->p_arg, sector, count, buf);
    }
    return -3;
}

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_BLK_H_
