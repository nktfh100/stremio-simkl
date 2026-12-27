export enum SimklMediaType {
	Movie = 'movies',
	Show = 'shows',
	Anime = 'anime',
}

export enum SimklAnimeType {
	TV = 'tv',
	Movie = 'movie',
	Special = 'special',
	OVA = 'ova',
	ONA = 'ona',
	MusicVideo = 'music video',
}

export enum StremioMediaType {
	Movie = 'movie',
	Series = 'series',
	Anime = 'anime',
}

export const convertStremioMediaTypeToSimkl = (
	type: string,
): SimklMediaType | null => {
	switch (type) {
		case StremioMediaType.Movie:
			return SimklMediaType.Movie;
		case StremioMediaType.Series:
			return SimklMediaType.Show;
		case StremioMediaType.Anime:
			return SimklMediaType.Anime;
		default:
			return null;
	}
};
