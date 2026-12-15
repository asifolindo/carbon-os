using CarbonOS.Api.Data;
using CarbonOS.Api.Models.Dtos;
using CarbonOS.Api.Models.Entities;
using CarbonOS.Api.Models.Enums;
using CarbonOS.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CarbonOS.Api.Controllers;

[Authorize]
[ApiController]
[Route("api")]
public class HierarchyController : ControllerBase
{
    private readonly CarbonDbContext _db;

    public HierarchyController(CarbonDbContext db)
    {
        _db = db;
    }

    [HttpGet("sectors")]
    public async Task<ActionResult<List<SectorDto>>> GetSectors()
    {
        var sectors = await _db.Sectors
            .AsNoTracking()
            .Include(s => s.Technologies)
            .Include(s => s.Topics.Where(t => !t.IsArchived))
            .OrderBy(s => s.DisplayOrder)
            .ThenBy(s => s.Name)
            .ToListAsync();

        var result = sectors.Select(s => new SectorDto(
            s.Id,
            s.Name,
            s.Slug,
            s.Description,
            s.ColorHex,
            s.IconName,
            s.DisplayOrder,
            s.Technologies.Count,
            s.Topics.Count,
            s.Topics.Count(t => t.Status == TopicStatus.Mastered),
            s.Topics.Sum(t => t.ActualStudyMinutes)
        )).ToList();

        return Ok(result);
    }

    [HttpPost("sectors")]
    public async Task<ActionResult<SectorDto>> CreateSector([FromBody] UpsertSectorRequest request)
    {
        var slug = await EnsureUniqueSectorSlugAsync(ChangelogService.Slugify(request.Name));
        var sector = new Sector
        {
            Name = request.Name.Trim(),
            Slug = slug,
            Description = request.Description.Trim(),
            ColorHex = string.IsNullOrWhiteSpace(request.ColorHex) ? "#5df0a8" : request.ColorHex,
            IconName = string.IsNullOrWhiteSpace(request.IconName) ? "Layers" : request.IconName,
            DisplayOrder = request.DisplayOrder
        };
        _db.Sectors.Add(sector);
        await _db.SaveChangesAsync();

        return Created($"api/sectors/{sector.Id}", new SectorDto(
            sector.Id, sector.Name, sector.Slug, sector.Description, sector.ColorHex, sector.IconName, sector.DisplayOrder, 0, 0, 0, 0));
    }

    [HttpPut("sectors/{id:int}")]
    public async Task<ActionResult<SectorDto>> UpdateSector(int id, [FromBody] UpsertSectorRequest request)
    {
        var sector = await _db.Sectors
            .Include(s => s.Technologies)
            .Include(s => s.Topics.Where(t => !t.IsArchived))
            .FirstOrDefaultAsync(s => s.Id == id)
            ?? throw new KeyNotFoundException($"Sector {id} was not found.");

        sector.Name = request.Name.Trim();
        sector.Description = request.Description.Trim();
        sector.ColorHex = request.ColorHex;
        sector.IconName = request.IconName;
        sector.DisplayOrder = request.DisplayOrder;
        await _db.SaveChangesAsync();

        return Ok(new SectorDto(
            sector.Id, sector.Name, sector.Slug, sector.Description, sector.ColorHex, sector.IconName, sector.DisplayOrder,
            sector.Technologies.Count, sector.Topics.Count,
            sector.Topics.Count(t => t.Status == TopicStatus.Mastered),
            sector.Topics.Sum(t => t.ActualStudyMinutes)));
    }

    [HttpDelete("sectors/{id:int}")]
    public async Task<IActionResult> DeleteSector(int id)
    {
        var sector = await _db.Sectors
            .Include(s => s.Technologies)
            .Include(s => s.Topics)
            .FirstOrDefaultAsync(s => s.Id == id)
            ?? throw new KeyNotFoundException($"Sector {id} was not found.");

        if (sector.Topics.Count > 0 || sector.Technologies.Count > 0)
        {
            throw new InvalidOperationException("Cannot delete a sector that still contains technologies or topics. Reassign or remove them first.");
        }

        _db.Sectors.Remove(sector);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    [HttpGet("technologies")]
    public async Task<ActionResult<List<TechnologyDto>>> GetTechnologies([FromQuery] int? sectorId = null)
    {
        // Self-heal blank workspaces created with 0 starter technologies so Topic creation is never blocked
        if (!sectorId.HasValue && !await _db.Technologies.AnyAsync())
        {
            var defaultSector = await _db.Sectors.OrderBy(s => s.DisplayOrder).FirstOrDefaultAsync();
            if (defaultSector == null)
            {
                defaultSector = new Sector
                {
                    Name = "Core Skills",
                    Slug = "core-skills",
                    Description = "Your primary learning domain.",
                    ColorHex = "#5df0a8",
                    IconName = "Layers",
                    DisplayOrder = 1
                };
                _db.Sectors.Add(defaultSector);
                await _db.SaveChangesAsync();
            }

            _db.Technologies.Add(new Technology
            {
                SectorId = defaultSector.Id,
                Name = "General",
                Slug = "general",
                Category = "Core",
                ColorHex = defaultSector.ColorHex,
                DisplayOrder = 1
            });
            await _db.SaveChangesAsync();
        }

        var query = _db.Technologies
            .AsNoTracking()
            .Include(t => t.Sector)
            .Include(t => t.SubjectModules)
            .Include(t => t.Topics.Where(top => !top.IsArchived))
            .AsQueryable();

        if (sectorId.HasValue)
        {
            query = query.Where(t => t.SectorId == sectorId.Value);
        }

        var techs = await query
            .OrderBy(t => t.Sector!.DisplayOrder)
            .ThenBy(t => t.DisplayOrder)
            .ThenBy(t => t.Name)
            .ToListAsync();

        return Ok(techs.Select(t => new TechnologyDto(
            t.Id,
            t.SectorId,
            t.Sector?.Name ?? "General",
            t.Name,
            t.Slug,
            t.Description,
            t.Category,
            t.ColorHex,
            t.DisplayOrder,
            t.Topics.Count,
            t.Topics.Count(x => x.Status == TopicStatus.Mastered),
            t.Topics.Sum(x => x.ActualStudyMinutes),
            t.SubjectModules
                .OrderBy(m => m.DisplayOrder)
                .Select(m => new SubjectModuleDto(m.Id, m.TechnologyId, m.Name, m.Description, m.DisplayOrder))
                .ToList()
        )).ToList());
    }

    [HttpPost("technologies")]
    public async Task<ActionResult<TechnologyDto>> CreateTechnology([FromBody] UpsertTechnologyRequest request)
    {
        var sector = await _db.Sectors.FindAsync(request.SectorId)
            ?? throw new KeyNotFoundException($"Sector {request.SectorId} was not found.");

        var baseSlug = ChangelogService.Slugify(request.Name);
        var slug = baseSlug;
        var idx = 2;
        while (await _db.Technologies.AnyAsync(t => t.Slug == slug))
        {
            slug = $"{baseSlug}-{idx++}";
        }

        var tech = new Technology
        {
            SectorId = sector.Id,
            Name = request.Name.Trim(),
            Slug = slug,
            Description = request.Description.Trim(),
            Category = request.Category.Trim(),
            ColorHex = string.IsNullOrWhiteSpace(request.ColorHex) ? sector.ColorHex : request.ColorHex,
            DisplayOrder = request.DisplayOrder
        };
        _db.Technologies.Add(tech);
        await _db.SaveChangesAsync();

        return Created($"api/technologies/{tech.Id}", new TechnologyDto(
            tech.Id, tech.SectorId, sector.Name, tech.Name, tech.Slug, tech.Description,
            tech.Category, tech.ColorHex, tech.DisplayOrder, 0, 0, 0, new List<SubjectModuleDto>()));
    }

    [HttpPut("technologies/{id:int}")]
    public async Task<ActionResult<TechnologyDto>> UpdateTechnology(int id, [FromBody] UpsertTechnologyRequest request)
    {
        var tech = await _db.Technologies
            .Include(t => t.SubjectModules)
            .Include(t => t.Topics.Where(x => !x.IsArchived))
            .FirstOrDefaultAsync(t => t.Id == id)
            ?? throw new KeyNotFoundException($"Technology {id} was not found.");

        var sector = await _db.Sectors.FindAsync(request.SectorId)
            ?? throw new KeyNotFoundException($"Sector {request.SectorId} was not found.");

        tech.SectorId = sector.Id;
        tech.Name = request.Name.Trim();
        tech.Description = request.Description.Trim();
        tech.Category = request.Category.Trim();
        tech.ColorHex = request.ColorHex;
        tech.DisplayOrder = request.DisplayOrder;
        await _db.SaveChangesAsync();

        return Ok(new TechnologyDto(
            tech.Id, tech.SectorId, sector.Name, tech.Name, tech.Slug, tech.Description,
            tech.Category, tech.ColorHex, tech.DisplayOrder, tech.Topics.Count,
            tech.Topics.Count(x => x.Status == TopicStatus.Mastered),
            tech.Topics.Sum(x => x.ActualStudyMinutes),
            tech.SubjectModules.Select(m => new SubjectModuleDto(m.Id, m.TechnologyId, m.Name, m.Description, m.DisplayOrder)).ToList()));
    }

    [HttpDelete("technologies/{id:int}")]
    public async Task<IActionResult> DeleteTechnology(int id)
    {
        var tech = await _db.Technologies
            .Include(t => t.Topics)
            .FirstOrDefaultAsync(t => t.Id == id)
            ?? throw new KeyNotFoundException($"Technology {id} was not found.");

        if (tech.Topics.Count > 0)
        {
            throw new InvalidOperationException("Cannot delete a technology that still contains topics. Reassign or delete its topics first.");
        }

        _db.Technologies.Remove(tech);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("modules")]
    public async Task<ActionResult<SubjectModuleDto>> CreateSubjectModule([FromBody] UpsertSubjectModuleRequest request)
    {
        if (!await _db.Technologies.AnyAsync(t => t.Id == request.TechnologyId))
        {
            throw new KeyNotFoundException($"Technology {request.TechnologyId} was not found.");
        }

        var mod = new SubjectModule
        {
            TechnologyId = request.TechnologyId,
            Name = request.Name.Trim(),
            Description = request.Description.Trim(),
            DisplayOrder = request.DisplayOrder
        };
        _db.SubjectModules.Add(mod);
        await _db.SaveChangesAsync();

        return Created($"api/modules/{mod.Id}", new SubjectModuleDto(mod.Id, mod.TechnologyId, mod.Name, mod.Description, mod.DisplayOrder));
    }

    private async Task<string> EnsureUniqueSectorSlugAsync(string baseSlug)
    {
        var slug = baseSlug;
        var idx = 2;
        while (await _db.Sectors.AnyAsync(s => s.Slug == slug))
        {
            slug = $"{baseSlug}-{idx++}";
        }
        return slug;
    }
}
